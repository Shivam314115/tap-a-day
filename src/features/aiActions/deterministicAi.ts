import { addDays, format, startOfWeek, subDays } from 'date-fns';

export interface ExtractedTaskCandidate {
  title: string;
  rawDatePhrase: string | null;
  resolvedDate: string | null; // YYYY-MM-DD in local calendar
}

export interface ExtractedDateMatch {
  raw: string;
  resolvedDate: string; // YYYY-MM-DD
}

export interface TasksAndDatesExtraction {
  tasks: ExtractedTaskCandidate[];
  dates: ExtractedDateMatch[];
}

export type LanguageHint = 'english' | 'spanish' | 'french' | 'german' | 'hindi' | 'non_latin' | 'other_latin';

const STOP_WORDS = new Set([
  'about', 'after', 'again', 'also', 'always', 'another', 'around', 'because', 'before',
  'being', 'between', 'could', 'doing', 'during', 'every', 'first', 'found', 'from',
  'going', 'great', 'having', 'house', 'into', 'just', 'later', 'like', 'little', 'made',
  'make', 'many', 'more', 'morning', 'evening', 'night', 'most', 'much', 'need', 'never',
  'other', 'over', 'really', 'right', 'same', 'should', 'since', 'some', 'something',
  'still', 'such', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they',
  'thing', 'things', 'think', 'this', 'those', 'through', 'time', 'today', 'tomorrow',
  'very', 'want', 'week', 'were', 'what', 'when', 'where', 'which', 'while', 'will',
  'with', 'would', 'yesterday', 'your',
  // Common Spanish/French/German stopwords
  'para', 'como', 'pero', 'esta', 'este', 'esto', 'todo', 'tengo', 'muy', 'bien',
  'avec', 'pour', 'dans', 'mais', 'nous', 'vous', 'cette', 'tout', 'tres', 'bien',
  'nicht', 'auch', 'noch', 'aber', 'oder', 'wenn', 'sein', 'haben', 'mich', 'mein',
]);

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export function detectLanguageHint(text: string): LanguageHint {
  const sample = text.trim();
  if (!sample) return 'english';
  if (/[\u0900-\u097F]/.test(sample)) return 'hindi';
  if (/[^\u0000-\u024F\u1E00-\u1EFF\s\d\p{P}\p{S}]/u.test(sample)) return 'non_latin';

  const lower = ` ${sample.toLowerCase()} `;
  if (/\b(hoy|mañana|ayer|gracias|porque|tengo|para|también)\b/.test(lower)) return 'spanish';
  if (/\b(aujourd'hui|demain|hier|merci|avec|pour|très|je suis)\b/.test(lower)) return 'french';
  if (/\b(heute|morgen|gestern|danke|nicht|und|ich habe)\b/.test(lower)) return 'german';
  return 'english';
}

export function languageInstruction(hint: LanguageHint): string {
  switch (hint) {
    case 'spanish':
      return 'Respond strictly in Spanish matching the user entry language.';
    case 'french':
      return 'Respond strictly in French matching the user entry language.';
    case 'german':
      return 'Respond strictly in German matching the user entry language.';
    case 'hindi':
      return 'Respond strictly in Hindi matching the user entry language.';
    case 'non_latin':
    case 'other_latin':
      return 'Respond strictly in the exact same language as the supplied journal text.';
    default:
      return 'Respond in clear English matching the journal text.';
  }
}

export function tokenizeUnicode(text: string): string[] {
  return (text.toLocaleLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]{2,}/gu) ?? [])
    .map((tok) => tok.replace(/^['-]+|['-]+$/g, ''))
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok) && !/^\d+$/.test(tok));
}

export function splitSentences(text: string): string[] {
  // Protect common title abbreviations (Dr., Mr., Mrs., Ms., Prof., St.) from sentence splitting
  const protectedText = text
    .replace(/\r\n?/g, '\n')
    .replace(/\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|vs|etc)\.\s+/g, '$1\u0000 ');

  return protectedText
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.replace(/\u0000/g, '.').replace(/^[-*•>\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 4);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Extractive summary using TF-IDF sentence centrality + position prior + deduplication.
 */
export function extractScoredSummary(text: string, maxSentences = 3): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const sentences = splitSentences(text);
  if (sentences.length <= maxSentences) {
    return sentences.join(' ');
  }

  const tf = new Map<string, number>();
  const df = new Map<string, number>();
  const sentTokens = sentences.map((s) => {
    const toks = tokenizeUnicode(s);
    const seen = new Set<string>();
    for (const tok of toks) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
      if (!seen.has(tok)) {
        seen.add(tok);
        df.set(tok, (df.get(tok) ?? 0) + 1);
      }
    }
    return new Set(toks);
  });

  const N = sentences.length;
  const scored = sentences.map((sentence, idx) => {
    const tokens = sentTokens[idx];
    let weight = 0;
    for (const tok of tokens) {
      const freq = tf.get(tok) ?? 1;
      const docFreq = df.get(tok) ?? 1;
      const idf = 1 + Math.log((N + 1) / (docFreq + 0.5));
      weight += freq * idf;
    }
    const norm = Math.sqrt(Math.max(1, tokens.size));
    const positionBonus = idx === 0 ? 0.8 : idx === N - 1 ? 0.35 : 0;
    const lengthBonus = sentence.length >= 35 && sentence.length <= 180 ? 0.4 : 0;
    return {
      idx,
      sentence,
      tokens,
      score: weight / norm + positionBonus + lengthBonus,
    };
  });

  const ranked = [...scored].sort((a, b) => b.score - a.score || a.idx - b.idx);
  const picked: typeof scored = [];
  for (const item of ranked) {
    if (picked.length >= maxSentences) break;
    if (picked.some((p) => jaccard(p.tokens, item.tokens) > 0.6)) continue;
    picked.push(item);
  }

  return picked
    .sort((a, b) => a.idx - b.idx)
    .map((p) => (/[.!?।]$/.test(p.sentence) ? p.sentence : `${p.sentence}.`))
    .join(' ');
}

/**
 * TF-IDF keyword/tag suggestion with optional corpus document frequency map.
 */
export function suggestTagsTfIdf(
  text: string,
  limit = 4,
  corpusDf?: Map<string, number>,
  corpusSize = 1,
): string[] {
  const sentences = splitSentences(text);
  const tf = new Map<string, number>();
  const localDf = new Map<string, number>();

  for (const sent of sentences.length > 0 ? sentences : [text]) {
    const toks = tokenizeUnicode(sent);
    const seen = new Set<string>();
    for (const tok of toks) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
      if (!seen.has(tok)) {
        seen.add(tok);
        localDf.set(tok, (localDf.get(tok) ?? 0) + 1);
      }
    }
  }

  const totalDocs = Math.max(corpusSize, sentences.length, 1);
  return Array.from(tf.entries())
    .map(([word, freq]) => {
      const df = corpusDf?.get(word) ?? localDf.get(word) ?? 1;
      // Reward focused repetition and rarity across corpus
      const idf = 1 + Math.log((totalDocs + 1) / (df + 0.5));
      return { word, score: freq * idf };
    })
    .sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
    .slice(0, limit)
    .map((item) => item.word);
}

/**
 * Picks a concise title from the strongest opening or salient sentence.
 */
export function suggestStrongestTitle(text: string): string {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return '';

  const tf = new Map<string, number>();
  for (const tok of tokenizeUnicode(text)) {
    tf.set(tok, (tf.get(tok) ?? 0) + 1);
  }

  let best = sentences[0];
  let bestScore = -1;
  sentences.slice(0, 4).forEach((s, idx) => {
    const toks = tokenizeUnicode(s);
    if (toks.length === 0) return;
    const keywordWeight = toks.reduce((sum, t) => sum + (tf.get(t) ?? 1), 0);
    const firstSentenceBonus = idx === 0 ? 2.5 : 0;
    const conciseness = s.length <= 72 ? 1.5 : 0.4;
    const score = keywordWeight / Math.sqrt(toks.length) + firstSentenceBonus + conciseness;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  });

  const clean = best.replace(/[.!?।]+$/, '').trim();
  if (clean.length <= 72) return clean;
  const sliced = clean.slice(0, 72);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim();
}

/**
 * Parses `YYYY-MM-DD` strictly in local calendar time (no UTC midnight drift).
 */
export function parseLocalYmd(dateStr?: string | null): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

export function resolveRelativeDatePhrase(
  rawPhrase: string,
  entryDateStr?: string | null,
): string | null {
  const base = parseLocalYmd(entryDateStr);
  const lower = rawPhrase.trim().toLowerCase();

  if (lower === 'today' || lower === 'tonight') {
    return format(base, 'yyyy-MM-dd');
  }
  if (lower === 'tomorrow') {
    return format(addDays(base, 1), 'yyyy-MM-dd');
  }
  if (lower === 'yesterday') {
    return format(subDays(base, 1), 'yyyy-MM-dd');
  }

  const inDaysMatch = lower.match(/^in\s+(\d+)\s+days?$/);
  if (inDaysMatch) {
    return format(addDays(base, parseInt(inDaysMatch[1], 10)), 'yyyy-MM-dd');
  }

  const inWeeksMatch = lower.match(/^in\s+(\d+)\s+weeks?$/);
  if (inWeeksMatch) {
    return format(addDays(base, parseInt(inWeeksMatch[1], 10) * 7), 'yyyy-MM-dd');
  }

  if (lower === 'next week') {
    const monday = startOfWeek(base, { weekStartsOn: 1 });
    return format(addDays(monday, 7), 'yyyy-MM-dd');
  }

  if (lower === 'this weekend') {
    const dayOfWeek = base.getDay();
    const daysUntilSat = (6 - dayOfWeek + 7) % 7;
    return format(addDays(base, daysUntilSat), 'yyyy-MM-dd');
  }

  const nextWeekdayMatch = lower.match(
    /^(?:next|on|this)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/,
  );
  if (nextWeekdayMatch) {
    const targetDay = WEEKDAY_INDEX[nextWeekdayMatch[1]];
    const currentDay = base.getDay();
    let delta = (targetDay - currentDay + 7) % 7;
    if (delta === 0 || lower.startsWith('next ')) {
      delta = delta === 0 ? 7 : delta;
    }
    return format(addDays(base, delta), 'yyyy-MM-dd');
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) {
    return lower;
  }

  const slashMatch = lower.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if (slashMatch) {
    const m = parseInt(slashMatch[1], 10);
    const d = parseInt(slashMatch[2], 10);
    let y = slashMatch[3] ? parseInt(slashMatch[3], 10) : base.getFullYear();
    if (y < 100) y += 2000;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return format(new Date(y, m - 1, d, 12, 0, 0, 0), 'yyyy-MM-dd');
    }
  }

  const monthDayMatch = lower.match(
    /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(\d{4}))?$/,
  );
  if (monthDayMatch) {
    const m = MONTH_INDEX[monthDayMatch[1]];
    const d = parseInt(monthDayMatch[2], 10);
    const y = monthDayMatch[3] ? parseInt(monthDayMatch[3], 10) : base.getFullYear();
    if (m !== undefined && d >= 1 && d <= 31) {
      return format(new Date(y, m, d, 12, 0, 0, 0), 'yyyy-MM-dd');
    }
  }

  return null;
}

const DATE_PHRASE_REGEX =
  /\b(today|tonight|tomorrow|yesterday|in\s+\d+\s+(?:days?|weeks?)|next\s+week|this\s+weekend|(?:next|on|this)\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s*\d{4})?)\b/gi;

export function extractTasksAndDates(
  text: string,
  entryDateStr?: string | null,
): TasksAndDatesExtraction {
  const sentences = splitSentences(text);
  const tasks: ExtractedTaskCandidate[] = [];
  const seenTasks = new Set<string>();
  const datesMap = new Map<string, string>();

  const taskPattern =
    /(?:remember to|need to|have to|must|should|todo:?|don't forget to|buy|call|email|schedule|finish|complete|pick up|send|book|renew|pay)\s+([^.!?।\n]{2,110})/i;

  for (const sentence of sentences) {
    const dateMatches = sentence.match(DATE_PHRASE_REGEX) ?? [];
    let firstResolvedInSentence: { raw: string; resolved: string } | null = null;

    for (const raw of dateMatches) {
      const resolved = resolveRelativeDatePhrase(raw, entryDateStr);
      if (resolved) {
        datesMap.set(`${raw.toLowerCase()}->${resolved}`, resolved);
        if (!firstResolvedInSentence) {
          firstResolvedInSentence = { raw, resolved };
        }
      }
    }

    const taskMatch = sentence.match(taskPattern);
    if (taskMatch) {
      const candidate = taskMatch[0].replace(/^todo:\s*/i, '').trim();
      const key = candidate.toLowerCase();
      if (!seenTasks.has(key)) {
        seenTasks.add(key);
        tasks.push({
          title: candidate,
          rawDatePhrase: firstResolvedInSentence?.raw ?? null,
          resolvedDate: firstResolvedInSentence?.resolved ?? null,
        });
      }
    }
  }

  const dates: ExtractedDateMatch[] = Array.from(datesMap.entries()).map(([key, resolvedDate]) => ({
    raw: key.split('->')[0],
    resolvedDate,
  }));

  return { tasks, dates };
}

/**
 * Formats selected notes, OCR fragments, and checklist items into a clean first-person
 * reflection without inventing any events beyond the supplied source material.
 */
export function composeFirstPersonDraft(sources: {
  typedNotes?: string[];
  ocrText?: string[];
  checklistItems?: string[];
  voiceTranscripts?: string[];
}): string {
  const sentences: string[] = [];

  for (const note of sources.typedNotes ?? []) {
    for (const s of splitSentences(note)) {
      const clean = s.replace(/^(?:[-*•]\s*)/, '').trim();
      if (!clean) continue;
      sentences.push(/[.!?।]$/.test(clean) ? clean : `${clean}.`);
    }
  }

  const checklist = (sources.checklistItems ?? []).map((c) => c.trim()).filter(Boolean);
  if (checklist.length > 0) {
    sentences.push(`On my list today: ${checklist.join(', ')}.`);
  }

  const ocr = (sources.ocrText ?? [])
    .map((o) => o.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (ocr.length > 0) {
    const snippet = ocr.join(' · ').slice(0, 220);
    sentences.push(`From my photo notes: "${snippet}".`);
  }

  const transcripts = (sources.voiceTranscripts ?? [])
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (transcripts.length > 0) {
    sentences.push(...transcripts.map((t) => (/[.!?।]$/.test(t) ? t : `${t}.`)));
  }

  return sentences.join(' ').trim();
}
