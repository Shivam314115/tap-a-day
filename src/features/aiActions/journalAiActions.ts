import { z } from 'zod';
import { isFeatureEnabled } from '@/src/config/features';
import { getDeviceAiCapabilities } from '@/src/platform/deviceCapabilities';
import { canRunLocalSlm, localAiManager } from '@/src/platform/localAi';
import { useAiSettingsStore } from './aiSettingsStore';
import {
  composeFirstPersonDraft,
  detectLanguageHint,
  extractScoredSummary,
  extractTasksAndDates,
  languageInstruction,
  suggestStrongestTitle,
  suggestTagsTfIdf,
} from './deterministicAi';
import {
  buildBudgetedPrompt,
  ContextBlock,
  runStructuredSlmWithRepair,
} from './promptBudget';

export type JournalAiAction = 'summary' | 'title_tags' | 'tasks_dates' | 'draft';

export type AiExecutionState = 'ready' | 'fallback' | 'disabled' | 'cancelled' | 'failed';

export interface JournalAiSources {
  typedNotes?: string[];
  ocrText?: string[];
  checklistItems?: string[];
  voiceTranscripts?: string[];
}

export interface JournalAiActionOptions {
  entryDate?: string; // YYYY-MM-DD in local timezone
  preferredModelId?: string | null;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (stage: 'loading' | 'generating' | 'unloading', progress01?: number) => void;
}

export interface JournalAiActionResult {
  action: JournalAiAction;
  text: string;
  engine: 'local_slm' | 'deterministic';
  status: AiExecutionState;
  statusMessage: string;
  modelId: string | null;
  sourceCount: number;
  usedRepair: boolean;
  latencyMs: number;
}

const SummarySchema = z.object({
  summary: z.string().min(4),
});

const TitleTagsSchema = z.object({
  title: z.string().min(2),
  tags: z.array(z.string().min(1)).max(6),
});

const TasksDatesSchema = z.object({
  tasks: z.array(
    z.object({
      title: z.string().min(2),
      date: z.string().nullable().optional(),
    }),
  ),
  dates: z.array(z.string()).optional().default([]),
});

const DraftSchema = z.object({
  draft: z.string().min(4),
});

function buildContextBlocks(sources: JournalAiSources): {
  blocks: ContextBlock[];
  joined: string;
  sourceCount: number;
} {
  const blocks: ContextBlock[] = [];
  let sourceCount = 0;

  for (const note of sources.typedNotes ?? []) {
    const clean = note.trim();
    if (clean) {
      blocks.push({ label: 'Typed note', content: clean });
      sourceCount++;
    }
  }
  for (const ocr of sources.ocrText ?? []) {
    const clean = ocr.trim();
    if (clean) {
      blocks.push({ label: 'Photo OCR text', content: clean });
      sourceCount++;
    }
  }
  for (const task of sources.checklistItems ?? []) {
    const clean = task.trim();
    if (clean) {
      blocks.push({ label: 'Checklist item', content: clean });
      sourceCount++;
    }
  }
  for (const transcript of sources.voiceTranscripts ?? []) {
    const clean = transcript.trim();
    if (clean) {
      blocks.push({ label: 'Voice transcript', content: clean });
      sourceCount++;
    }
  }

  const joined = blocks.map((b) => b.content).join('\n');
  return { blocks, joined, sourceCount };
}

function deterministicActionText(
  action: JournalAiAction,
  sources: JournalAiSources,
  joinedText: string,
  entryDate?: string,
): string {
  const clean = joinedText.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return 'Add a note or select OCR text to get a grounded suggestion.';
  }

  if (action === 'summary') {
    return extractScoredSummary(joinedText, 3);
  }

  if (action === 'title_tags') {
    const title = suggestStrongestTitle(joinedText);
    const tags = suggestTagsTfIdf(joinedText, 4);
    return [`Title: ${title}`, `Tags: ${tags.map((t) => `#${t}`).join(', ')}`]
      .filter(Boolean)
      .join('\n');
  }

  if (action === 'tasks_dates') {
    const extracted = extractTasksAndDates(joinedText, entryDate);
    const taskLines = extracted.tasks.length
      ? extracted.tasks.map((t) =>
          t.resolvedDate ? `• ${t.title} (${t.resolvedDate})` : `• ${t.title}`,
        )
      : ['• None found'];
    const dateLabels = extracted.dates.length
      ? Array.from(
          new Set(
            extracted.dates.map((d) =>
              d.raw.toLowerCase() === d.resolvedDate
                ? d.resolvedDate
                : `${d.raw} -> ${d.resolvedDate}`,
            ),
          ),
        ).join(', ')
      : 'None found';
    return [`Possible tasks:\n${taskLines.join('\n')}`, `Possible dates: ${dateLabels}`].join(
      '\n\n',
    );
  }

  return composeFirstPersonDraft(sources);
}

function promptConfigFor(
  action: JournalAiAction,
  langNote: string,
  entryDate?: string,
): {
  system: string;
  instruction: string;
  repairHint: string;
  maxTokens: number;
} {
  const system = `You are a private journal assistant. Use ONLY the supplied local sources. Never invent events, people, feelings, or dates. ${langNote}`;

  if (action === 'summary') {
    return {
      system,
      instruction:
        'Return JSON {"summary": "..."} summarizing the selected journal sources in at most 3 sentences.',
      repairHint: 'Required JSON shape: {"summary": "string"}',
      maxTokens: 130,
    };
  }
  if (action === 'title_tags') {
    return {
      system,
      instruction:
        'Return JSON {"title": "...", "tags": ["tag1", "tag2"]} with one short title and up to 4 lowercase tags without #.',
      repairHint: 'Required JSON shape: {"title": "string", "tags": ["tag1", "tag2"]}',
      maxTokens: 90,
    };
  }
  if (action === 'tasks_dates') {
    return {
      system,
      instruction: `Entry date is ${entryDate || 'today'}. Extract ONLY explicit tasks and dates from the text, resolving relative dates to YYYY-MM-DD. Return JSON {"tasks": [{"title": "...", "date": "YYYY-MM-DD or null"}], "dates": ["YYYY-MM-DD"]}.`,
      repairHint:
        'Required JSON shape: {"tasks": [{"title": "string", "date": "YYYY-MM-DD or null"}], "dates": ["YYYY-MM-DD"]}',
      maxTokens: 150,
    };
  }
  return {
    system,
    instruction:
      'Write a concise first-person journal draft using ONLY the supplied sources. Return JSON {"draft": "..."}.',
    repairHint: 'Required JSON shape: {"draft": "string"}',
    maxTokens: 170,
  };
}

export async function runJournalAiAction(
  action: JournalAiAction,
  sources: JournalAiSources,
  options: JournalAiActionOptions = {},
): Promise<JournalAiActionResult> {
  const startedAt = Date.now();
  const { blocks, joined, sourceCount } = buildContextBlocks(sources);

  if (!isFeatureEnabled('smartFeatures') || !useAiSettingsStore.getState().smartFeaturesEnabled) {
    return {
      action,
      text: 'Smart features are turned off in Settings.',
      engine: 'deterministic',
      status: 'disabled',
      statusMessage: 'Smart features are disabled in Settings.',
      modelId: null,
      sourceCount,
      usedRepair: false,
      latencyMs: Date.now() - startedAt,
    };
  }

  if (!joined.trim()) {
    return {
      action,
      text: 'Add a note or select OCR text to get a grounded suggestion.',
      engine: 'deterministic',
      status: 'ready',
      statusMessage: 'Waiting for source text.',
      modelId: null,
      sourceCount: 0,
      usedRepair: false,
      latencyMs: Date.now() - startedAt,
    };
  }

  if (options.signal?.aborted) {
    return {
      action,
      text: deterministicActionText(action, sources, joined, options.entryDate),
      engine: 'deterministic',
      status: 'cancelled',
      statusMessage: 'Cancelled. Showing offline deterministic draft.',
      modelId: null,
      sourceCount,
      usedRepair: false,
      latencyMs: Date.now() - startedAt,
    };
  }

  const caps = getDeviceAiCapabilities();
  const preferredId = options.preferredModelId ?? useAiSettingsStore.getState().selectedModelId;
  let usedRepair = false;
  let fallbackReason = 'Using offline deterministic fallback.';

  if (isFeatureEnabled('localSlm') && localAiManager.hasInferenceBridge()) {
    try {
      const downloaded = await localAiManager.getDownloadedModels();
      const candidate =
        (preferredId
          ? downloaded.find((d) => d.spec.id === preferredId)
          : undefined) ??
        downloaded.find((d) => canRunLocalSlm(d.spec, caps).allowed);

      if (candidate) {
        const gate = canRunLocalSlm(candidate.spec, caps);
        if (gate.allowed) {
          const langHint = detectLanguageHint(joined);
          const cfg = promptConfigFor(action, languageInstruction(langHint), options.entryDate);
          const budgeted = buildBudgetedPrompt({
            systemPrompt: cfg.system,
            instruction: cfg.instruction,
            contextBlocks: blocks,
            maxContextTokens: candidate.spec.contextLimit,
            maxOutputTokens: cfg.maxTokens,
          });

          if (action === 'summary') {
            const res = await runStructuredSlmWithRepair({
              modelId: candidate.spec.id,
              systemPrompt: budgeted.systemPrompt,
              userPrompt: budgeted.userPrompt,
              schema: SummarySchema,
              repairHint: cfg.repairHint,
              maxTokens: cfg.maxTokens,
              timeoutMs: options.timeoutMs,
              signal: options.signal,
              onProgress: options.onProgress,
            });
            usedRepair = res.usedRepair;
            if (res.ok) {
              return {
                action,
                text: res.data.summary.trim(),
                engine: 'local_slm',
                status: 'ready',
                statusMessage: `On-device model (${candidate.spec.name})`,
                modelId: res.modelId,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            if (res.cancelled) {
              return {
                action,
                text: deterministicActionText(action, sources, joined, options.entryDate),
                engine: 'deterministic',
                status: 'cancelled',
                statusMessage: 'Cancelled. Showing offline deterministic draft.',
                modelId: null,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            fallbackReason = `Offline fallback (${res.reason})`;
          } else if (action === 'title_tags') {
            const res = await runStructuredSlmWithRepair({
              modelId: candidate.spec.id,
              systemPrompt: budgeted.systemPrompt,
              userPrompt: budgeted.userPrompt,
              schema: TitleTagsSchema,
              repairHint: cfg.repairHint,
              maxTokens: cfg.maxTokens,
              timeoutMs: options.timeoutMs,
              signal: options.signal,
              onProgress: options.onProgress,
            });
            usedRepair = res.usedRepair;
            if (res.ok) {
              const cleanTags = res.data.tags
                .map((t) => t.trim().replace(/^#/, '').toLowerCase())
                .filter(Boolean)
                .slice(0, 4);
              return {
                action,
                text: `Title: ${res.data.title.trim().slice(0, 72)}\nTags: ${cleanTags
                  .map((t) => `#${t}`)
                  .join(', ')}`,
                engine: 'local_slm',
                status: 'ready',
                statusMessage: `On-device model (${candidate.spec.name})`,
                modelId: res.modelId,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            if (res.cancelled) {
              return {
                action,
                text: deterministicActionText(action, sources, joined, options.entryDate),
                engine: 'deterministic',
                status: 'cancelled',
                statusMessage: 'Cancelled. Showing offline deterministic draft.',
                modelId: null,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            fallbackReason = `Offline fallback (${res.reason})`;
          } else if (action === 'tasks_dates') {
            const res = await runStructuredSlmWithRepair({
              modelId: candidate.spec.id,
              systemPrompt: budgeted.systemPrompt,
              userPrompt: budgeted.userPrompt,
              schema: TasksDatesSchema,
              repairHint: cfg.repairHint,
              maxTokens: cfg.maxTokens,
              timeoutMs: options.timeoutMs,
              signal: options.signal,
              onProgress: options.onProgress,
            });
            usedRepair = res.usedRepair;
            if (res.ok) {
              const taskLines = res.data.tasks.length
                ? res.data.tasks.map((t) =>
                    t.date ? `• ${t.title.trim()} (${t.date})` : `• ${t.title.trim()}`,
                  )
                : ['• None found'];
              const datesLine = res.data.dates.length
                ? Array.from(new Set(res.data.dates)).join(', ')
                : 'None found';
              return {
                action,
                text: `Possible tasks:\n${taskLines.join('\n')}\n\nPossible dates: ${datesLine}`,
                engine: 'local_slm',
                status: 'ready',
                statusMessage: `On-device model (${candidate.spec.name})`,
                modelId: res.modelId,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            if (res.cancelled) {
              return {
                action,
                text: deterministicActionText(action, sources, joined, options.entryDate),
                engine: 'deterministic',
                status: 'cancelled',
                statusMessage: 'Cancelled. Showing offline deterministic draft.',
                modelId: null,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            fallbackReason = `Offline fallback (${res.reason})`;
          } else {
            const res = await runStructuredSlmWithRepair({
              modelId: candidate.spec.id,
              systemPrompt: budgeted.systemPrompt,
              userPrompt: budgeted.userPrompt,
              schema: DraftSchema,
              repairHint: cfg.repairHint,
              maxTokens: cfg.maxTokens,
              timeoutMs: options.timeoutMs,
              signal: options.signal,
              onProgress: options.onProgress,
            });
            usedRepair = res.usedRepair;
            if (res.ok) {
              return {
                action,
                text: res.data.draft.trim(),
                engine: 'local_slm',
                status: 'ready',
                statusMessage: `On-device model (${candidate.spec.name})`,
                modelId: res.modelId,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            if (res.cancelled) {
              return {
                action,
                text: deterministicActionText(action, sources, joined, options.entryDate),
                engine: 'deterministic',
                status: 'cancelled',
                statusMessage: 'Cancelled. Showing offline deterministic draft.',
                modelId: null,
                sourceCount,
                usedRepair,
                latencyMs: Date.now() - startedAt,
              };
            }
            fallbackReason = `Offline fallback (${res.reason})`;
          }
        } else if (gate.reason) {
          fallbackReason = `Using offline fallback (${gate.reason})`;
        }
      }
    } catch {
      fallbackReason = 'Using offline deterministic fallback.';
    }
  }

  return {
    action,
    text: deterministicActionText(action, sources, joined, options.entryDate),
    engine: 'deterministic',
    status: 'fallback',
    statusMessage: fallbackReason,
    modelId: null,
    sourceCount,
    usedRepair,
    latencyMs: Date.now() - startedAt,
  };
}

export interface LiveWritingSuggestion {
  prompt: string;
  continuation: string;
  suggestedTags: string[];
}

/**
 * Fast, non-blocking live writing companion ("AI Spark") while journaling.
 * Never auto-applies anything — user taps to insert or dismisses.
 */
export function generateLiveWritingSuggestion(input: {
  text: string;
  title?: string;
  mood?: string | null;
  photoCaptions?: string[];
  ocrTexts?: string[];
}): LiveWritingSuggestion | null {
  if (!isFeatureEnabled('smartFeatures') || !useAiSettingsStore.getState().smartFeaturesEnabled) {
    return null;
  }

  const cleanText = input.text.trim();
  const lower = cleanText.toLowerCase();
  const combinedContext = [
    input.title ?? '',
    cleanText,
    ...(input.photoCaptions ?? []),
    ...(input.ocrTexts ?? []),
  ]
    .join(' ')
    .trim();

  if (cleanText.length < 12 && (input.photoCaptions?.length ?? 0) === 0 && (input.ocrTexts?.length ?? 0) === 0) {
    return null;
  }

  const suggestedTags = combinedContext ? suggestTagsTfIdf(combinedContext, 3) : [];

  if ((input.ocrTexts?.length ?? 0) > 0 && cleanText.length < 40) {
    const snippet = input.ocrTexts![0].trim().slice(0, 72);
    return {
      prompt: 'Turn your photo details into a quick memory note:',
      continuation: `Today I captured "${snippet}" — what made this worth remembering was `,
      suggestedTags,
    };
  }

  if (/\b(work|exam|study|project|office|meeting|class|deadline)\b/i.test(lower)) {
    return {
      prompt: 'What was one small win or lesson from today?',
      continuation: 'One thing that went better than expected today was ',
      suggestedTags,
    };
  }

  if (/\b(friend|family|mom|dad|sister|brother|love|dinner|coffee|walk|date)\b/i.test(lower)) {
    return {
      prompt: 'Capture a tiny detail from that conversation or moment:',
      continuation: 'The detail I do not want to forget from being together was ',
      suggestedTags,
    };
  }

  if (/\b(tired|stressed|anxious|hard|overwhelmed|sad|rough)\b/i.test(lower)) {
    return {
      prompt: 'Give yourself a gentle closing thought for tonight:',
      continuation: 'Even though today felt heavy, one thing I appreciate about myself right now is ',
      suggestedTags,
    };
  }

  if (input.mood === 'happy' || input.mood === 'grateful' || /\b(happy|amazing|great|excited|proud)\b/i.test(lower)) {
    return {
      prompt: 'Bottle this feeling for Future You:',
      continuation: 'If I read this a year from now, I want to remember how it felt when ',
      suggestedTags,
    };
  }

  return {
    prompt: 'Keep the flow going with one more honest sentence:',
    continuation: 'What stayed with me most from today was ',
    suggestedTags,
  };
}
