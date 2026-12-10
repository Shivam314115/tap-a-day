/**
 * Token-Budgeted Local RAG Retriever & TextRank Extractor
 *
 * Pure TypeScript, zero native memory footprint:
 * - Compresses multi-entry diaries + OCR photo text into concise high-signal
 *   snippets so low/mid-tier SLMs never exceed context limits.
 * - Powers fast offline "Ask My Diary" semantic/BM25 retrieval with citations.
 */

import { endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subDays, subMonths, subWeeks } from 'date-fns';
import { ILocalDb } from '@/src/platform/localDb';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';
import { queryMemoryFts } from './ftsIndex';

export interface JournalDocument {
  memoryId: string;
  date: string;
  title: string | null;
  mood: string | null;
  placeName: string | null;
  isHighlight: boolean;
  bodyText: string;
  ocrText: string;
  captionsText: string;
}

export interface RankedHighlight {
  date: string;
  mood: string | null;
  placeName: string | null;
  title: string | null;
  sentence: string;
  sourceType: 'note' | 'ocr' | 'title';
  score: number;
}

export interface RetrievedPassage {
  memoryId: string;
  date: string;
  title: string | null;
  mood: string | null;
  placeName: string | null;
  excerpt: string;
  matchType: 'note' | 'ocr' | 'title' | 'place' | 'mood';
  score: number;
}

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'all', 'am', 'an', 'and', 'any', 'are', 'as', 'at',
  'be', 'because', 'been', 'before', 'being', 'between', 'both', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during',
  'each', 'few', 'for', 'from', 'further',
  'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'him', 'his', 'how',
  'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just',
  'me', 'more', 'most', 'my', 'myself',
  'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'out', 'over', 'own',
  'same', 'she', 'should', 'so', 'some', 'such',
  'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'today',
  'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would',
  'you', 'your', 'yours', 'day', 'felt', 'really',
  'go', 'went', 'going', 'get', 'got', 'see', 'saw', 'use', 'used', 'make', 'made',
  'take', 'took', 'come', 'came', 'give', 'gave', 'know', 'knew', 'tell', 'told',
]);

export function tokenize(text: string): string[] {
  return (text.toLocaleLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? [])
    .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export interface ParsedDateFilter {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
  strippedQuery: string;
}

const MONTH_NAMES: Record<string, number> = {
  january: 0, jan: 0,
  february: 1, feb: 1,
  march: 2, mar: 2,
  april: 3, apr: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};

function stripDateTokens(question: string, matchedPhrase: string): string {
  return question
    .replace(new RegExp(matchedPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' ')
    .replace(/\b(happened|during|around|entries|entry|notes?|memories|memory|tell me|what did i do)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseDateFilterFromQuestion(
  question: string,
  now: Date = new Date(),
): ParsedDateFilter | null {
  const localNow = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const lower = question.toLocaleLowerCase();

  // 1. Exact YYYY-MM-DD
  const exactIso = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (exactIso) {
    return {
      startDate: exactIso[1],
      endDate: exactIso[1],
      label: exactIso[1],
      strippedQuery: stripDateTokens(question, exactIso[0]),
    };
  }

  // 2. today / yesterday
  if (/\btoday\b/.test(lower)) {
    const d = format(localNow, 'yyyy-MM-dd');
    return { startDate: d, endDate: d, label: 'today', strippedQuery: stripDateTokens(question, 'today') };
  }
  if (/\byesterday\b/.test(lower)) {
    const d = format(subDays(localNow, 1), 'yyyy-MM-dd');
    return { startDate: d, endDate: d, label: 'yesterday', strippedQuery: stripDateTokens(question, 'yesterday') };
  }

  // 3. this week / last week
  if (/\bthis week\b/.test(lower)) {
    const weekStart = startOfWeek(localNow, { weekStartsOn: 1 });
    const rollingStart = subDays(localNow, 6);
    const s = rollingStart < weekStart ? rollingStart : weekStart;
    const e = endOfWeek(localNow, { weekStartsOn: 1 });
    return {
      startDate: format(s, 'yyyy-MM-dd'),
      endDate: format(e, 'yyyy-MM-dd'),
      label: 'this week',
      strippedQuery: stripDateTokens(question, 'this week'),
    };
  }
  if (/\blast week\b/.test(lower)) {
    const ref = subWeeks(localNow, 1);
    const s = startOfWeek(ref, { weekStartsOn: 1 });
    const e = endOfWeek(ref, { weekStartsOn: 1 });
    return {
      startDate: format(s, 'yyyy-MM-dd'),
      endDate: format(e, 'yyyy-MM-dd'),
      label: 'last week',
      strippedQuery: stripDateTokens(question, 'last week'),
    };
  }

  // 4. this month / last month
  if (/\bthis month\b/.test(lower)) {
    const s = startOfMonth(localNow);
    const e = endOfMonth(localNow);
    return {
      startDate: format(s, 'yyyy-MM-dd'),
      endDate: format(e, 'yyyy-MM-dd'),
      label: 'this month',
      strippedQuery: stripDateTokens(question, 'this month'),
    };
  }
  if (/\blast month\b/.test(lower)) {
    const ref = subMonths(localNow, 1);
    const s = startOfMonth(ref);
    const e = endOfMonth(ref);
    return {
      startDate: format(s, 'yyyy-MM-dd'),
      endDate: format(e, 'yyyy-MM-dd'),
      label: 'last month',
      strippedQuery: stripDateTokens(question, 'last month'),
    };
  }

  // 5. "last March", "in March 2025", "March 2025", "in March"
  const monthRegex =
    /\b(?:(last|this|in)\s+)?(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:\s+(20\d{2}))?\b/i;
  const monthMatch = question.match(monthRegex);
  if (monthMatch) {
    const qualifier = monthMatch[1]?.toLowerCase();
    const monthName = monthMatch[2].toLowerCase();
    const targetMonth = MONTH_NAMES[monthName];
    const explicitYear = monthMatch[3] ? parseInt(monthMatch[3], 10) : null;
    if (targetMonth !== undefined) {
      let year = explicitYear ?? localNow.getFullYear();
      if (!explicitYear) {
        if (qualifier === 'last') {
          year = targetMonth < localNow.getMonth() ? localNow.getFullYear() : localNow.getFullYear() - 1;
        } else if (qualifier !== 'this' && targetMonth > localNow.getMonth()) {
          year = localNow.getFullYear() - 1;
        }
      }
      const ref = new Date(year, targetMonth, 1, 12, 0, 0, 0);
      return {
        startDate: format(startOfMonth(ref), 'yyyy-MM-dd'),
        endDate: format(endOfMonth(ref), 'yyyy-MM-dd'),
        label: format(ref, 'MMMM yyyy'),
        strippedQuery: stripDateTokens(question, monthMatch[0]),
      };
    }
  }

  // 6. this year / last year / explicit year
  if (/\bthis year\b/.test(lower)) {
    const y = localNow.getFullYear();
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      label: `${y}`,
      strippedQuery: stripDateTokens(question, 'this year'),
    };
  }
  if (/\blast year\b/.test(lower)) {
    const y = localNow.getFullYear() - 1;
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      label: `${y}`,
      strippedQuery: stripDateTokens(question, 'last year'),
    };
  }
  const yearMatch = lower.match(/\b(?:in\s+)?(20\d{2})\b/);
  if (yearMatch) {
    const y = yearMatch[1];
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      label: y,
      strippedQuery: stripDateTokens(question, yearMatch[0]),
    };
  }

  return null;
}

export function buildJournalDocuments(
  memories: LocalMemory[],
  itemsByMemoryId: Map<string, LocalMemoryItem[]>,
): JournalDocument[] {
  return memories.map((m) => {
    const items = itemsByMemoryId.get(m.id) || [];
    const bodyParts: string[] = [];
    const ocrParts: string[] = [];
    const captionParts: string[] = [];
    let resolvedPlace = m.place_name ?? null;

    for (const item of items) {
      if (item.item_type === 'text' && item.text_content?.trim()) {
        bodyParts.push(item.text_content.trim());
      } else if (
        (item.item_type === 'photo' || item.item_type === 'video' || item.item_type === 'voice') &&
        item.text_content?.trim()
      ) {
        captionParts.push(item.text_content.trim());
      }

      if (item.item_type === 'voice' && item.transcript_text?.trim()) {
        bodyParts.push(item.transcript_text.trim());
      }

      if (item.item_type === 'photo' && (item.ocr_text?.trim() || item.ai_context?.trim())) {
        if (item.ocr_text?.trim()) ocrParts.push(item.ocr_text.trim());
        if (item.ai_context?.trim()) ocrParts.push(item.ai_context.trim());
      }

      if (!resolvedPlace && item.place_name?.trim()) {
        resolvedPlace = item.place_name.trim();
      }
    }

    return {
      memoryId: m.id,
      date: m.date,
      title: m.title ?? null,
      mood: m.mood ?? null,
      placeName: resolvedPlace,
      isHighlight: Boolean(m.is_highlight),
      bodyText: bodyParts.join('\n'),
      ocrText: ocrParts.join('\n'),
      captionsText: captionParts.join(' · '),
    };
  });
}

function splitCandidateSentences(text: string): string[] {
  if (!text.trim()) return [];
  return text
    .replace(/\r\n?/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*>#\s]+/, '').trim())
    .filter((s) => s.length >= 12)
    .map((s) => (s.length > 220 ? `${s.slice(0, 217).trim()}...` : s));
}

function jaccardSimilarity(tokensA: Set<string>, tokensB: Set<string>): number {
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Extracts distinctive non-stopword themes/keywords across a set of journal documents.
 */
export function extractTopKeywords(docs: JournalDocument[], limit = 6): string[] {
  const tf = new Map<string, number>();
  const df = new Map<string, number>();

  for (const doc of docs) {
    const combined = `${doc.title || ''} ${doc.bodyText} ${doc.captionsText} ${doc.ocrText}`;
    const tokens = tokenize(combined);
    const seen = new Set<string>();
    for (const tok of tokens) {
      if (/^\d+$/.test(tok)) continue; // Ignore bare numbers
      tf.set(tok, (tf.get(tok) || 0) + 1);
      if (!seen.has(tok)) {
        seen.add(tok);
        df.set(tok, (df.get(tok) || 0) + 1);
      }
    }
  }

  const totalDocs = Math.max(1, docs.length);
  return Array.from(tf.entries())
    .map(([word, freq]) => {
      const docFreq = df.get(word) || 1;
      const score = freq * (1 + Math.log((totalDocs + 1) / docFreq));
      return { word, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.word);
}

/**
 * Ranks and deduplicates salient sentences across entries using TF-IDF centrality
 * + highlight/title/OCR boosts, tightly bounded within `maxChars`.
 */
export function rankHighlightsForSummary(
  docs: JournalDocument[],
  maxChars = 1800,
  maxItems = 8,
): RankedHighlight[] {
  const candidates: (RankedHighlight & { tokens: Set<string> })[] = [];

  const termGlobalCounts = new Map<string, number>();

  for (const doc of docs) {
    const noteSentences = splitCandidateSentences(doc.bodyText);
    noteSentences.forEach((sentence, idx) => {
      const toks = tokenize(sentence);
      if (toks.length < 2) return;
      for (const t of toks) termGlobalCounts.set(t, (termGlobalCounts.get(t) || 0) + 1);
      candidates.push({
        date: doc.date,
        mood: doc.mood,
        placeName: doc.placeName,
        title: doc.title,
        sentence,
        sourceType: 'note',
        score: (doc.isHighlight ? 1.8 : 0) + (idx === 0 ? 0.6 : 0),
        tokens: new Set(toks),
      });
    });

    if (doc.title && doc.title.trim().length >= 4 && noteSentences.length === 0) {
      const toks = tokenize(doc.title);
      for (const t of toks) termGlobalCounts.set(t, (termGlobalCounts.get(t) || 0) + 1);
      candidates.push({
        date: doc.date,
        mood: doc.mood,
        placeName: doc.placeName,
        title: doc.title,
        sentence: doc.title.trim(),
        sourceType: 'title',
        score: (doc.isHighlight ? 1.6 : 0.4),
        tokens: new Set(toks),
      });
    }

    if (doc.ocrText.trim()) {
      const ocrLine = doc.ocrText.split('\n').slice(0, 2).join(' · ').slice(0, 140);
      const toks = tokenize(ocrLine);
      if (toks.length >= 2) {
        for (const t of toks) termGlobalCounts.set(t, (termGlobalCounts.get(t) || 0) + 1);
        candidates.push({
          date: doc.date,
          mood: doc.mood,
          placeName: doc.placeName,
          title: doc.title,
          sentence: `Photo scan: ${ocrLine}`,
          sourceType: 'ocr',
          score: 0.45 + (doc.isHighlight ? 0.8 : 0),
          tokens: new Set(toks),
        });
      }
    }
  }

  for (const cand of candidates) {
    let centrality = 0;
    for (const tok of cand.tokens) {
      centrality += Math.log(1 + (termGlobalCounts.get(tok) || 1));
    }
    const norm = Math.sqrt(Math.max(1, cand.tokens.size));
    cand.score += centrality / norm;
  }

  candidates.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));

  const selected: RankedHighlight[] = [];
  const selectedTokens: Set<string>[] = [];
  let charBudget = 0;

  for (const cand of candidates) {
    if (selected.length >= maxItems) break;
    const lineCost = cand.sentence.length + 28;
    if (charBudget + lineCost > maxChars && selected.length > 0) continue;

    const isNearDuplicate = selectedTokens.some(
      (prev) => jaccardSimilarity(prev, cand.tokens) > 0.6,
    );
    if (isNearDuplicate) continue;

    selected.push({
      date: cand.date,
      mood: cand.mood,
      placeName: cand.placeName,
      title: cand.title,
      sentence: cand.sentence,
      sourceType: cand.sourceType,
      score: cand.score,
    });
    selectedTokens.push(cand.tokens);
    charBudget += lineCost;
  }

  return selected;
}

/**
 * Formats selected highlights cleanly into a compact token-budgeted SLM prompt block.
 */
export function packHighlightsContext(
  highlights: RankedHighlight[],
  maxChars = 1800,
): string {
  const lines: string[] = [];
  let total = 0;
  for (const h of highlights) {
    const meta = [h.date, h.mood, h.placeName].filter(Boolean).join(' · ');
    const line = `- [${meta}] ${h.sentence}`;
    if (total + line.length + 1 > maxChars && lines.length > 0) break;
    lines.push(line);
    total += line.length + 1;
  }
  return lines.join('\n');
}

function buildMatchedExcerpt(sourceText: string, queryTokens: string[]): string {
  const clean = sourceText.replace(/\s+/g, ' ').trim();
  if (clean.length <= 180) return clean;

  const lower = clean.toLowerCase();
  for (const tok of queryTokens) {
    const idx = lower.indexOf(tok);
    if (idx !== -1) {
      const start = Math.max(0, idx - 50);
      const end = Math.min(clean.length, idx + 130);
      return `${start > 0 ? '...' : ''}${clean.slice(start, end).trim()}${
        end < clean.length ? '...' : ''
      }`;
    }
  }
  return `${clean.slice(0, 177).trim()}...`;
}

export interface RetrievePassagesOptions {
  dateFilter?: ParsedDateFilter | null;
  candidateMemoryIds?: Set<string> | null;
}

/**
 * BM25-style retriever for "Ask My Diary" local Q&A across notes, titles, places, moods, and OCR.
 */
export function retrieveRelevantPassages(
  query: string,
  docs: JournalDocument[],
  maxChars = 1800,
  topK = 5,
  options: RetrievePassagesOptions = {},
): RetrievedPassage[] {
  const dateFilter = options.dateFilter ?? null;
  const scopedDocs = docs.filter((doc) => {
    if (dateFilter && (doc.date < dateFilter.startDate || doc.date > dateFilter.endDate)) {
      return false;
    }
    if (options.candidateMemoryIds && options.candidateMemoryIds.size > 0) {
      return options.candidateMemoryIds.has(doc.memoryId);
    }
    return true;
  });

  const effectiveQuery = dateFilter ? dateFilter.strippedQuery : query;
  const queryTokens = tokenize(effectiveQuery);
  const rawLower = effectiveQuery.toLowerCase().trim();

  // Pure date-range query (e.g. "What happened last March?")
  if (queryTokens.length === 0 && rawLower.length < 2) {
    if (!dateFilter) return [];
    const sortedByDate = [...scopedDocs].sort((a, b) => b.date.localeCompare(a.date));
    const dateHits: RetrievedPassage[] = [];
    let usedChars = 0;
    for (const doc of sortedByDate) {
      if (dateHits.length >= topK) break;
      const snippetSource =
        doc.bodyText || doc.captionsText || doc.ocrText || doc.title || `Mood: ${doc.mood || 'Entry'}`;
      const excerpt = buildMatchedExcerpt(snippetSource, []);
      if (usedChars + excerpt.length > maxChars && dateHits.length > 0) break;
      dateHits.push({
        memoryId: doc.memoryId,
        date: doc.date,
        title: doc.title,
        mood: doc.mood,
        placeName: doc.placeName,
        excerpt,
        matchType: doc.bodyText ? 'note' : doc.ocrText ? 'ocr' : 'title',
        score: doc.isHighlight ? 1.5 : 1.0,
      });
      usedChars += excerpt.length + 30;
    }
    return dateHits;
  }

  // Document frequency across scoped corpus for IDF weighting
  const df = new Map<string, number>();
  for (const qt of queryTokens) {
    let count = 0;
    for (const d of scopedDocs) {
      const hay = `${d.title || ''} ${d.bodyText} ${d.ocrText} ${d.placeName || ''} ${d.mood || ''} ${d.captionsText}`.toLowerCase();
      if (hay.includes(qt)) count++;
    }
    df.set(qt, count);
  }

  const N = Math.max(1, scopedDocs.length);
  const scored: RetrievedPassage[] = [];

  for (const doc of scopedDocs) {
    const titleLower = (doc.title || '').toLowerCase();
    const bodyLower = `${doc.bodyText} ${doc.captionsText}`.toLowerCase();
    const ocrLower = doc.ocrText.toLowerCase();
    const placeLower = (doc.placeName || '').toLowerCase();
    const moodLower = (doc.mood || '').toLowerCase();

    let score = 0;
    let bestType: RetrievedPassage['matchType'] = 'note';
    let bestFieldScore = 0;
    let bestFieldText = doc.bodyText || doc.captionsText || doc.title || '';

    const searchTokens = queryTokens.length > 0 ? queryTokens : [rawLower];

    for (const tok of searchTokens) {
      const docFreq = df.get(tok) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));

      let fieldHits = 0;
      if (titleLower.includes(tok)) {
        const s = idf * 2.4;
        score += s;
        fieldHits++;
        if (s > bestFieldScore) {
          bestFieldScore = s;
          bestType = 'title';
          bestFieldText = doc.title || '';
        }
      }
      if (placeLower.includes(tok)) {
        const s = idf * 2.2;
        score += s;
        fieldHits++;
        if (s > bestFieldScore) {
          bestFieldScore = s;
          bestType = 'place';
          bestFieldText = doc.bodyText || `Location: ${doc.placeName}`;
        }
      }
      if (moodLower.includes(tok)) {
        const s = idf * 1.6;
        score += s;
        fieldHits++;
        if (s > bestFieldScore) {
          bestFieldScore = s;
          bestType = 'mood';
          bestFieldText = doc.bodyText || doc.title || `Mood: ${doc.mood}`;
        }
      }
      if (bodyLower.includes(tok)) {
        const s = idf * 2.0;
        score += s;
        fieldHits++;
        if (s >= bestFieldScore) {
          bestFieldScore = s;
          bestType = 'note';
          bestFieldText = doc.bodyText || doc.captionsText;
        }
      }
      if (ocrLower.includes(tok)) {
        const s = idf * 1.9;
        score += s;
        fieldHits++;
        if (s > bestFieldScore && !bodyLower.includes(tok)) {
          bestFieldScore = s;
          bestType = 'ocr';
          bestFieldText = doc.ocrText;
        }
      }

      if (fieldHits > 0 && rawLower.length >= 4 && `${titleLower} ${bodyLower} ${ocrLower}`.includes(rawLower)) {
        score += 2.5;
      }
    }

    if (score > 0) {
      if (doc.isHighlight) score += 0.3;
      scored.push({
        memoryId: doc.memoryId,
        date: doc.date,
        title: doc.title,
        mood: doc.mood,
        placeName: doc.placeName,
        excerpt: buildMatchedExcerpt(bestFieldText, searchTokens),
        matchType: bestType,
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));

  const bounded: RetrievedPassage[] = [];
  let usedChars = 0;
  for (const item of scored) {
    if (bounded.length >= topK) break;
    if (usedChars + item.excerpt.length > maxChars && bounded.length > 0) break;
    bounded.push(item);
    usedChars += item.excerpt.length + 30;
  }

  return bounded;
}

/**
 * Queries SQLite FTS5 + date filters first when running on native SQLite,
 * and ranks/extracts bounded snippets across matching documents.
 */
export async function retrieveRelevantPassagesWithFts(
  db: ILocalDb,
  query: string,
  docs: JournalDocument[],
  maxChars = 1800,
  topK = 5,
  now: Date = new Date(),
): Promise<{ passages: RetrievedPassage[]; dateFilter: ParsedDateFilter | null; usedFts5: boolean }> {
  const dateFilter = parseDateFilterFromQuestion(query, now);
  const effectiveQuery = dateFilter ? dateFilter.strippedQuery : query;
  const queryTokens = tokenize(effectiveQuery);

  let candidateMemoryIds: Set<string> | null = null;
  let usedFts5 = false;

  if (queryTokens.length > 0) {
    const ftsRows = await queryMemoryFts(db, {
      query: queryTokens.join(' '),
      startDate: dateFilter?.startDate ?? null,
      endDate: dateFilter?.endDate ?? null,
      limit: Math.max(25, topK * 6),
    });
    if (ftsRows !== null) {
      usedFts5 = true;
      if (ftsRows.length > 0) {
        candidateMemoryIds = new Set(ftsRows.map((r) => r.memory_id));
      } else {
        // Fallback to full scan inside date window in case of punctuation/substring edge cases
        candidateMemoryIds = null;
      }
    }
  }

  const passages = retrieveRelevantPassages(query, docs, maxChars, topK, {
    dateFilter,
    candidateMemoryIds,
  });

  return { passages, dateFilter, usedFts5 };
}
