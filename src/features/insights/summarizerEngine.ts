/**
 * Hybrid On-Device Journal Summarizer & Grounded Q&A Engine
 *
 * Strategy:
 * 1. Exact numbers always come from deterministic SQLite `statsService` (never LLM-guessed)
 * 2. Caches period recaps in `local_ai_summaries` using `source_fingerprint` (< 2ms hit)
 * 3. Uses FTS5 + natural-language date filters for Q&A retrieval
 * 4. Runs optional quantized SLM via `localAiManager` with token budget, JSON schema + 1 repair retry, timeout, and cancel
 * 5. Always enforces the grounded Q&A contract ("Draft: check against your entries.")
 */

import { format, parseISO } from 'date-fns';
import { z } from 'zod';
import { isFeatureEnabled } from '@/src/config/features';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { getDeviceAiCapabilities } from '@/src/platform/deviceCapabilities';
import { canRunLocalSlm, localAiManager } from '@/src/platform/localAi';
import { crypto } from '@/src/platform/crypto';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import {
  detectLanguageHint,
  languageInstruction,
} from '@/src/features/aiActions/deterministicAi';
import {
  buildBudgetedPrompt,
  ContextBlock,
  runStructuredSlmWithRepair,
} from '@/src/features/aiActions/promptBudget';
import { JournalStats, StatsPeriod, statsService, StatsService } from './statsService';
import {
  buildJournalDocuments,
  extractTopKeywords,
  RankedHighlight,
  rankHighlightsForSummary,
  RetrievedPassage,
  retrieveRelevantPassagesWithFts,
} from './ragRetriever';

export type SummaryEngineUsed = 'extractive' | 'local_slm';
export type InsightsAiStatus = 'ready' | 'fallback' | 'disabled' | 'cancelled';

export const QA_DRAFT_LABEL = 'Draft: check against your entries.';

const PeriodSummarySchema = z.object({
  summary: z.string().min(10),
});

const QaAnswerSchema = z.object({
  answer: z.string().min(4),
});

export interface PeriodSummaryResult {
  period: StatsPeriod;
  periodKey: string;
  periodLabel: string;
  summaryText: string;
  engine: SummaryEngineUsed;
  status: InsightsAiStatus;
  statusMessage: string;
  modelId: string | null;
  cached: boolean;
  stats: JournalStats;
  topKeywords: string[];
  highlights: RankedHighlight[];
  latencyMs: number;
}

export interface DiaryAnswerResult {
  question: string;
  answer: string;
  engine: SummaryEngineUsed;
  status: InsightsAiStatus;
  statusMessage: string;
  modelId: string | null;
  sources: RetrievedPassage[];
  dateFilterLabel?: string | null;
  usedFts5?: boolean;
  latencyMs: number;
}

function formatReadableDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

export function composeExtractiveSummary(
  stats: JournalStats,
  highlights: RankedHighlight[],
  topKeywords: string[],
): string {
  if (stats.totalMemories === 0) {
    return `No journal entries recorded for ${stats.periodLabel} yet. Add a quick reflection, photo, or voice note anytime to see your summary come together.`;
  }

  const parts: string[] = [];

  const mediaBits: string[] = [];
  if (stats.mediaCounts.photos > 0) {
    mediaBits.push(
      `${stats.mediaCounts.photos} photo${stats.mediaCounts.photos === 1 ? '' : 's'}`,
    );
  }
  if (stats.mediaCounts.videos > 0) {
    mediaBits.push(
      `${stats.mediaCounts.videos} video${stats.mediaCounts.videos === 1 ? '' : 's'}`,
    );
  }
  if (stats.mediaCounts.voice > 0) {
    mediaBits.push(
      `${stats.mediaCounts.voice} voice note${stats.mediaCounts.voice === 1 ? '' : 's'}`,
    );
  }

  const lead = `In ${stats.periodLabel}, you captured ${stats.totalMemories} memory ${
    stats.totalMemories === 1 ? 'page' : 'pages'
  } totaling ${stats.totalWords.toLocaleString()} words${
    mediaBits.length > 0 ? `, along with ${mediaBits.join(', ')}` : ''
  }.`;
  parts.push(lead);

  const moodAndPlace: string[] = [];
  if (stats.dominantMood) {
    moodAndPlace.push(
      `Your most frequent mood was ${stats.dominantMood.label} (${stats.dominantMood.percentage}%)`,
    );
  }
  if (stats.topPlaces.length > 0) {
    moodAndPlace.push(
      `and you pinned moments at ${stats.topPlaces
        .slice(0, 2)
        .map((p) => p.name)
        .join(' and ')}`,
    );
  }
  if (moodAndPlace.length > 0) {
    parts.push(`${moodAndPlace.join(' ')}.`);
  }

  if (topKeywords.length > 0) {
    parts.push(`Key themes: ${topKeywords.slice(0, 5).join(', ')}.`);
  }

  if (highlights.length > 0) {
    const bulletLines = highlights
      .slice(0, 3)
      .map((h) => `• ${formatReadableDate(h.date)}: "${h.sentence}"`);
    parts.push(`Notable moments:\n${bulletLines.join('\n')}`);
  }

  return parts.join('\n\n');
}

function appendDraftLabel(text: string): string {
  const clean = text.trim();
  if (clean.includes(QA_DRAFT_LABEL)) return clean;
  return `${clean}\n\n${QA_DRAFT_LABEL}`;
}

export class SummarizerEngine {
  constructor(
    private db: ILocalDb = localDb,
    private statsSvc: StatsService = statsService,
  ) {}

  async generatePeriodSummary(
    period: StatsPeriod,
    options: {
      forceRefresh?: boolean;
      preferredModelId?: string | null;
      now?: Date;
      timeoutMs?: number;
      signal?: AbortSignal;
      onProgress?: (stage: 'loading' | 'generating' | 'unloading', progress01?: number) => void;
    } = {},
  ): Promise<PeriodSummaryResult> {
    const startedAt = Date.now();
    const {
      forceRefresh = false,
      preferredModelId = null,
      now = new Date(),
      timeoutMs,
      signal,
      onProgress,
    } = options;

    const smartEnabled =
      isFeatureEnabled('smartFeatures') && useAiSettingsStore.getState().smartFeaturesEnabled;

    const { stats, memories, itemsByMemoryId } = await this.statsSvc.computeStats(
      period,
      now,
    );
    const docs = buildJournalDocuments(memories, itemsByMemoryId);
    const caps = getDeviceAiCapabilities();

    const topKeywords = extractTopKeywords(docs, 6);
    const highlights = rankHighlightsForSummary(docs, caps.maxContextChars, 6);

    if (!smartEnabled) {
      return {
        period,
        periodKey: stats.periodKey,
        periodLabel: stats.periodLabel,
        summaryText: composeExtractiveSummary(stats, highlights, topKeywords),
        engine: 'extractive',
        status: 'disabled',
        statusMessage: 'Smart features are off in Settings; showing exact stats and excerpts.',
        modelId: null,
        cached: false,
        stats,
        topKeywords,
        highlights,
        latencyMs: Date.now() - startedAt,
      };
    }

    // 1. Check fingerprint cache in local_ai_summaries
    if (!forceRefresh) {
      try {
        const cachedRow = await this.db.getFirstAsync<any>(
          `SELECT * FROM local_ai_summaries WHERE period_type = ? AND period_key = ?`,
          [period, stats.periodKey],
        );
        if (
          cachedRow &&
          cachedRow.source_fingerprint === stats.sourceFingerprint &&
          cachedRow.summary_text &&
          (!preferredModelId || cachedRow.model_id === preferredModelId)
        ) {
          return {
            period,
            periodKey: stats.periodKey,
            periodLabel: stats.periodLabel,
            summaryText: String(cachedRow.summary_text),
            engine: (cachedRow.engine as SummaryEngineUsed) || 'extractive',
            status: 'ready',
            statusMessage:
              cachedRow.engine === 'local_slm'
                ? `Cached on-device recap (${cachedRow.model_id || 'local model'})`
                : 'Using offline extractive summary',
            modelId: cachedRow.model_id ?? null,
            cached: true,
            stats,
            topKeywords,
            highlights,
            latencyMs: Date.now() - startedAt,
          };
        }
      } catch {
        // Proceed smoothly if cache table is unavailable
      }
    }

    let summaryText = '';
    let engine: SummaryEngineUsed = 'extractive';
    let usedModelId: string | null = null;
    let status: InsightsAiStatus = 'fallback';
    let statusMessage = 'Using offline deterministic fallback.';

    // 2. Attempt opt-in Local SLM if native bridge + verified GGUF exist + RAM gate passes
    if (
      stats.totalMemories > 0 &&
      isFeatureEnabled('localSlm') &&
      localAiManager.hasInferenceBridge() &&
      !signal?.aborted
    ) {
      try {
        const downloaded = await localAiManager.getDownloadedModels();
        const resolvedModelId = preferredModelId ?? useAiSettingsStore.getState().selectedModelId;
        const candidate =
          (resolvedModelId
            ? downloaded.find((d) => d.spec.id === resolvedModelId)
            : undefined) ?? downloaded.find((d) => canRunLocalSlm(d.spec, caps).allowed);

        if (candidate && canRunLocalSlm(candidate.spec, caps).allowed) {
          const langSample = highlights.map((h) => h.sentence).join(' ');
          const langHint = detectLanguageHint(langSample);

          const contextBlocks: ContextBlock[] = [
            {
              label: 'Exact stats',
              content: `${stats.periodLabel}: ${stats.totalMemories} entries, ${stats.totalWords} words, dominant mood ${
                stats.dominantMood?.label || 'None'
              }, places ${stats.topPlaces.map((p) => p.name).join(', ') || 'None'}, themes ${
                topKeywords.join(', ') || 'General reflections'
              }.`,
            },
            ...highlights.map((h) => ({
              label: `${h.date}${h.mood ? ` · ${h.mood}` : ''}`,
              content: h.sentence,
            })),
          ];

          const budgeted = buildBudgetedPrompt({
            systemPrompt: `You are a warm, concise personal diary assistant. Summarize strictly from the provided facts and entries without inventing any events or numbers. ${languageInstruction(langHint)}`,
            instruction:
              'Write a calm 2-3 sentence reflection and return JSON {"summary": "..."}.',
            contextBlocks,
            maxContextTokens: candidate.spec.contextLimit,
            maxOutputTokens: 170,
          });

          const res = await runStructuredSlmWithRepair({
            modelId: candidate.spec.id,
            systemPrompt: budgeted.systemPrompt,
            userPrompt: budgeted.userPrompt,
            schema: PeriodSummarySchema,
            repairHint: 'Required JSON shape: {"summary": "2-3 sentence string"}',
            maxTokens: 170,
            timeoutMs,
            signal,
            onProgress,
          });

          if (res.ok) {
            summaryText = res.data.summary.trim();
            engine = 'local_slm';
            usedModelId = res.modelId;
            status = 'ready';
            statusMessage = `On-device model (${candidate.spec.name})`;
          } else if (res.cancelled) {
            status = 'cancelled';
            statusMessage = 'Cancelled. Showing offline deterministic summary.';
          } else {
            status = 'fallback';
            statusMessage = `Using offline fallback (${res.reason})`;
          }
        }
      } catch {
        status = 'fallback';
        statusMessage = 'Using offline deterministic fallback.';
      }
    }

    // 3. Zero-RAM deterministic + TextRank fallback
    if (!summaryText) {
      summaryText = composeExtractiveSummary(stats, highlights, topKeywords);
      engine = 'extractive';
      usedModelId = null;
    }

    // 4. Persist fingerprint cache
    try {
      const cacheId = `${period}:${stats.periodKey}`;
      await this.db.runAsync(
        `INSERT OR REPLACE INTO local_ai_summaries (id, period_type, period_key, summary_text, source_fingerprint, engine, model_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cacheId || crypto.generateUUID(),
          period,
          stats.periodKey,
          summaryText,
          stats.sourceFingerprint,
          engine,
          usedModelId,
          new Date().toISOString(),
        ],
      );
    } catch {
      // Cache persistence is non-critical
    }

    return {
      period,
      periodKey: stats.periodKey,
      periodLabel: stats.periodLabel,
      summaryText,
      engine,
      status,
      statusMessage,
      modelId: usedModelId,
      cached: false,
      stats,
      topKeywords,
      highlights,
      latencyMs: Date.now() - startedAt,
    };
  }

  /**
   * Answers natural-language questions grounded strictly in retrieved user entries, OCR scans, and SQL stats.
   */
  async answerDiaryQuestion(
    question: string,
    options: {
      preferredModelId?: string | null;
      now?: Date;
      timeoutMs?: number;
      signal?: AbortSignal;
      onProgress?: (stage: 'loading' | 'generating' | 'unloading', progress01?: number) => void;
    } = {},
  ): Promise<DiaryAnswerResult> {
    const startedAt = Date.now();
    const trimmed = question.trim();
    if (!trimmed) {
      return {
        question: '',
        answer: 'Ask something about your notes, scanned photo text, places, or moods.',
        engine: 'extractive',
        status: 'ready',
        statusMessage: 'Ready to search your journal.',
        modelId: null,
        sources: [],
        latencyMs: 0,
      };
    }

    if (!isFeatureEnabled('smartFeatures') || !useAiSettingsStore.getState().smartFeaturesEnabled) {
      return {
        question: trimmed,
        answer: 'Smart features are turned off in Settings.',
        engine: 'extractive',
        status: 'disabled',
        statusMessage: 'Smart features are disabled in Settings.',
        modelId: null,
        sources: [],
        latencyMs: Date.now() - startedAt,
      };
    }

    const now = options.now ?? new Date();
    const { stats, memories, itemsByMemoryId } = await this.statsSvc.computeStats('all', now);
    const docs = buildJournalDocuments(memories, itemsByMemoryId);
    const caps = getDeviceAiCapabilities();

    const lowerQ = trimmed.toLowerCase();
    const isStatsQuestion =
      /\b(how many|total|streak|most|often|count|average|moods?|stats)\b/i.test(lowerQ);
    const isHabitOrReflectionQuestion =
      /\b(habits?|routines?|consistent|consistency|discipline|good\s+at|good\s+things?|strengths?|patterns?|every\s+day|daily|about\s+me|myself|hobbies|interests?)\b/i.test(
        lowerQ,
      );

    let habitSummaryLines: string[] = [];
    if (isHabitOrReflectionQuestion) {
      try {
        const taskRows = await this.db.getAllAsync<{
          title: string;
          habit_key: string | null;
          is_completed: number;
          date: string;
        }>(
          'SELECT title, habit_key, is_completed, date FROM local_tasks WHERE is_completed = 1 OR habit_key IS NOT NULL ORDER BY date DESC LIMIT 400',
        );
        const habitCounts = new Map<string, number>();
        for (const row of taskRows) {
          if (row.is_completed !== 1) continue;
          const label = (row.habit_key || row.title || '').trim();
          if (!label) continue;
          habitCounts.set(label, (habitCounts.get(label) ?? 0) + 1);
        }
        habitSummaryLines = [...habitCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([label, count]) => `${label} (${count}x)`);
      } catch {
        // Optional tasks table in isolated tests
      }
    }

    const { passages: sources, dateFilter, usedFts5 } = await retrieveRelevantPassagesWithFts(
      this.db,
      trimmed,
      docs,
      caps.maxContextChars,
      5,
      now,
    );

    const hasAggregateEvidence =
      isStatsQuestion ||
      (isHabitOrReflectionQuestion && (habitSummaryLines.length > 0 || docs.length > 0));

    // Grounded Q&A contract: if no entries match and it's not a pure aggregate stats/habit query,
    // never invoke the SLM and state plainly that no evidence was found.
    if (sources.length === 0 && !hasAggregateEvidence) {
      const dateNote = dateFilter ? ` for ${dateFilter.label}` : '';
      return {
        question: trimmed,
        answer: appendDraftLabel(
          `No matching entries were found in your journal${dateNote} for "${trimmed}".`,
        ),
        engine: 'extractive',
        status: 'ready',
        statusMessage: 'No matching journal evidence found.',
        modelId: null,
        sources: [],
        dateFilterLabel: dateFilter?.label ?? null,
        usedFts5,
        latencyMs: Date.now() - startedAt,
      };
    }

    if (options.signal?.aborted) {
      return {
        question: trimmed,
        answer: appendDraftLabel(
          sources.length > 0
            ? `Closest match on ${formatReadableDate(sources[0].date)}: "${sources[0].excerpt}"`
            : 'Cancelled.',
        ),
        engine: 'extractive',
        status: 'cancelled',
        statusMessage: 'Cancelled. Showing retrieved local excerpts.',
        modelId: null,
        sources,
        dateFilterLabel: dateFilter?.label ?? null,
        usedFts5,
        latencyMs: Date.now() - startedAt,
      };
    }

    let answer = '';
    let engine: SummaryEngineUsed = 'extractive';
    let usedModelId: string | null = null;
    let status: InsightsAiStatus = 'fallback';
    let statusMessage = 'Using offline deterministic retrieval.';

    // Only call SLM when we actually have retrieved journal or habit evidence
    if (
      (sources.length > 0 || habitSummaryLines.length > 0) &&
      isFeatureEnabled('localSlm') &&
      localAiManager.hasInferenceBridge()
    ) {
      try {
        const downloaded = await localAiManager.getDownloadedModels();
        const resolvedModelId =
          options.preferredModelId ?? useAiSettingsStore.getState().selectedModelId;
        const candidate =
          (resolvedModelId
            ? downloaded.find((d) => d.spec.id === resolvedModelId)
            : undefined) ?? downloaded.find((d) => canRunLocalSlm(d.spec, caps).allowed);

        if (candidate && canRunLocalSlm(candidate.spec, caps).allowed) {
          const langHint = detectLanguageHint(trimmed);
          const contextBlocks: ContextBlock[] = [
            {
              label: 'Question',
              content: trimmed,
            },
            ...(habitSummaryLines.length > 0
              ? [{ label: 'Completed habits', content: habitSummaryLines.join(', ') }]
              : []),
            ...(dateFilter
              ? [{ label: 'Date filter', content: `${dateFilter.label} (${dateFilter.startDate} to ${dateFilter.endDate})` }]
              : []),
            ...sources.map((s) => ({
              label: `[${s.date}${s.mood ? ` · ${s.mood}` : ''}${s.placeName ? ` · ${s.placeName}` : ''} | ${s.matchType}]`,
              content: s.excerpt,
            })),
          ];

          const budgeted = buildBudgetedPrompt({
            systemPrompt: `Answer the user question strictly using ONLY the provided journal excerpts. Cite exact entry dates (YYYY-MM-DD). Never invent facts. ${languageInstruction(langHint)}`,
            instruction: 'Return JSON {"answer": "..."} grounded in the excerpts below.',
            contextBlocks,
            maxContextTokens: candidate.spec.contextLimit,
            maxOutputTokens: 160,
          });

          const res = await runStructuredSlmWithRepair({
            modelId: candidate.spec.id,
            systemPrompt: budgeted.systemPrompt,
            userPrompt: budgeted.userPrompt,
            schema: QaAnswerSchema,
            repairHint: 'Required JSON shape: {"answer": "string"}',
            maxTokens: 160,
            timeoutMs: options.timeoutMs,
            signal: options.signal,
            onProgress: options.onProgress,
          });

          if (res.ok) {
            answer = appendDraftLabel(res.data.answer);
            engine = 'local_slm';
            usedModelId = res.modelId;
            status = 'ready';
            statusMessage = `On-device model (${candidate.spec.name})`;
          } else if (res.cancelled) {
            status = 'cancelled';
            statusMessage = 'Cancelled. Showing retrieved local excerpts.';
          } else {
            status = 'fallback';
            statusMessage = `Using offline fallback (${res.reason})`;
          }
        }
      } catch {
        status = 'fallback';
        statusMessage = 'Using offline deterministic retrieval.';
      }
    }

    if (!answer) {
      if (isHabitOrReflectionQuestion && (habitSummaryLines.length > 0 || docs.length > 0)) {
        const topTopics = extractTopKeywords(docs, 4);
        const parts: string[] = [];
        if (habitSummaryLines.length > 0) {
          parts.push(`Completed habits & routines: ${habitSummaryLines.join(', ')}.`);
        }
        if (stats.totalMemories > 0) {
          parts.push(
            `Journaling consistency: ${stats.totalMemories} remembered day${stats.totalMemories === 1 ? '' : 's'} (${stats.totalWords.toLocaleString()} words)${
              stats.dominantMood
                ? `, most often feeling ${stats.dominantMood.label}`
                : ''
            }.`,
          );
        }
        if (topTopics.length > 0) {
          parts.push(`Recurring themes: ${topTopics.join(', ')}.`);
        }
        if (sources.length > 0) {
          parts.push(
            `Related entry (${formatReadableDate(sources[0].date)}): "${sources[0].excerpt}"`,
          );
        }
        answer = appendDraftLabel(parts.join(' '));
        status = 'ready';
        statusMessage = 'Synthesized from your local habits, stats & entries.';
      } else if (sources.length === 0 && isStatsQuestion) {
        if (dateFilter) {
          const scopedCount = docs.filter(
            (d) => d.date >= dateFilter.startDate && d.date <= dateFilter.endDate,
          ).length;
          answer = appendDraftLabel(
            scopedCount === 0
              ? `No matching entries were found for ${dateFilter.label}.`
              : `You recorded ${scopedCount} memory ${scopedCount === 1 ? 'page' : 'pages'} during ${dateFilter.label}.`,
          );
        } else {
          answer = appendDraftLabel(
            `Across all entries, you have ${stats.totalMemories} memory pages (${stats.totalWords.toLocaleString()} words), ${stats.mediaCounts.ocrIndexedPhotos} OCR-indexed photo${stats.mediaCounts.ocrIndexedPhotos === 1 ? '' : 's'}${
              stats.dominantMood
                ? `, and your most common mood is ${stats.dominantMood.label} (${stats.dominantMood.count} entries)`
                : ''
            }.`,
          );
        }
        status = 'ready';
        statusMessage = 'Computed from exact local SQLite records.';
      } else {
        const topSource = sources[0];
        const ocrNotice =
          topSource.matchType === 'ocr' ? ' (found inside scanned photo text)' : '';
        const statPrefix = isStatsQuestion
          ? `Found ${sources.length} matching page${sources.length === 1 ? '' : 's'} (${stats.totalMemories} entries overall). `
          : '';
        answer = appendDraftLabel(
          `${statPrefix}Closest match on ${formatReadableDate(topSource.date)}${ocrNotice}: "${topSource.excerpt}"`,
        );
      }
    }

    return {
      question: trimmed,
      answer,
      engine,
      status,
      statusMessage,
      modelId: usedModelId,
      sources,
      dateFilterLabel: dateFilter?.label ?? null,
      usedFts5,
      latencyMs: Date.now() - startedAt,
    };
  }
}

export const summarizerEngine = new SummarizerEngine();
