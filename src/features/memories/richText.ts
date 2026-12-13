import type {
  InkColorId,
  JournalFontId,
  PenTipId,
} from '../../theme/journalFontStore';

export interface RichTextStyle {
  fontId?: JournalFontId;
  inkColorId?: InkColorId;
  penTipId?: PenTipId;
  bold?: boolean;
  italic?: boolean;
  highlight?: boolean;
}

export interface RichTextSpan extends RichTextStyle {
  text: string;
}

const STYLE_KEYS: (keyof RichTextStyle)[] = [
  'fontId',
  'inkColorId',
  'penTipId',
  'bold',
  'italic',
  'highlight',
];

export function stylesEqual(a?: RichTextStyle, b?: RichTextStyle): boolean {
  for (const key of STYLE_KEYS) {
    if ((a?.[key] ?? undefined) !== (b?.[key] ?? undefined)) {
      return false;
    }
  }
  return true;
}

function cleanStyle(style?: RichTextStyle): RichTextStyle {
  const out: RichTextStyle = {};
  if (!style) return out;
  if (style.fontId) out.fontId = style.fontId;
  if (style.inkColorId) out.inkColorId = style.inkColorId;
  if (style.penTipId) out.penTipId = style.penTipId;
  if (style.bold) out.bold = true;
  if (style.italic) out.italic = true;
  if (style.highlight) out.highlight = true;
  return out;
}

export function mergeAdjacentSpans(spans: RichTextSpan[]): RichTextSpan[] {
  const result: RichTextSpan[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const prev = result[result.length - 1];
    if (prev && stylesEqual(prev, span)) {
      prev.text += span.text;
    } else {
      result.push({ ...cleanStyle(span), text: span.text });
    }
  }
  return result;
}

export function spansToPlainText(spans: RichTextSpan[]): string {
  return spans.map((s) => s.text).join('');
}

export function ensureSpansForText(
  spans: RichTextSpan[] | undefined,
  text: string,
  fallbackStyle?: RichTextStyle
): RichTextSpan[] {
  if (!text) return [];
  if (spans && spans.length > 0 && spansToPlainText(spans) === text) {
    return mergeAdjacentSpans(spans);
  }
  return [{ ...cleanStyle(fallbackStyle), text }];
}

function sliceSpans(
  spans: RichTextSpan[],
  start: number,
  end: number
): RichTextSpan[] {
  if (end <= start) return [];
  const out: RichTextSpan[] = [];
  let cursor = 0;
  for (const span of spans) {
    const spanStart = cursor;
    const spanEnd = cursor + span.text.length;
    cursor = spanEnd;
    if (spanEnd <= start || spanStart >= end) continue;
    const localStart = Math.max(0, start - spanStart);
    const localEnd = Math.min(span.text.length, end - spanStart);
    const slice = span.text.slice(localStart, localEnd);
    if (slice) {
      out.push({ ...cleanStyle(span), text: slice });
    }
  }
  return out;
}

/**
 * Applies a plain-text edit diff onto rich spans so existing words keep their
 * individual styles while newly inserted characters inherit `activeStyle`.
 */
export function applyTextDiff(
  prevSpans: RichTextSpan[],
  prevText: string,
  nextText: string,
  activeStyle: RichTextStyle
): RichTextSpan[] {
  if (!nextText) return [];
  const baseSpans = ensureSpansForText(prevSpans, prevText, activeStyle);
  if (prevText === nextText) return baseSpans;

  const minLen = Math.min(prevText.length, nextText.length);
  let prefixLen = 0;
  while (
    prefixLen < minLen &&
    prevText.charCodeAt(prefixLen) === nextText.charCodeAt(prefixLen)
  ) {
    prefixLen++;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    prevText.charCodeAt(prevText.length - 1 - suffixLen) ===
      nextText.charCodeAt(nextText.length - 1 - suffixLen)
  ) {
    suffixLen++;
  }

  const inserted = nextText.slice(prefixLen, nextText.length - suffixLen);
  const prefixSpans = sliceSpans(baseSpans, 0, prefixLen);
  const suffixSpans = sliceSpans(
    baseSpans,
    prevText.length - suffixLen,
    prevText.length
  );

  const combined = [...prefixSpans];
  if (inserted) {
    combined.push({ ...cleanStyle(activeStyle), text: inserted });
  }
  combined.push(...suffixSpans);
  return mergeAdjacentSpans(combined);
}

export function findWordRangeAtCursor(
  text: string,
  cursor: number
): { start: number; end: number } | null {
  if (!text) return null;
  const clamped = Math.max(0, Math.min(cursor, text.length));
  const isWordChar = (idx: number) =>
    idx >= 0 && idx < text.length && !/\s/.test(text[idx]);

  let anchor = clamped;
  if (!isWordChar(anchor)) {
    if (isWordChar(clamped - 1)) {
      anchor = clamped - 1;
    } else {
      return null;
    }
  }

  let start = anchor;
  while (start > 0 && isWordChar(start - 1)) start--;
  let end = anchor + 1;
  while (end < text.length && isWordChar(end)) end++;

  return start < end ? { start, end } : null;
}

/**
 * Applies a style patch only to the selected range, or if collapsed, only to
 * the word under the cursor. Never mutates unrelated words.
 */
export function applyStyleToSelectionOrWord(
  spans: RichTextSpan[],
  fullText: string,
  selStart: number,
  selEnd: number,
  patch: Partial<RichTextStyle>,
  fallbackStyle?: RichTextStyle
): { spans: RichTextSpan[]; affectedRange: { start: number; end: number } | null } {
  const base = ensureSpansForText(spans, fullText, fallbackStyle);
  const start = Math.max(0, Math.min(selStart, selEnd));
  const end = Math.min(fullText.length, Math.max(selStart, selEnd));

  const range =
    start < end ? { start, end } : findWordRangeAtCursor(fullText, start);
  if (!range) {
    return { spans: base, affectedRange: null };
  }

  const before = sliceSpans(base, 0, range.start);
  const target = sliceSpans(base, range.start, range.end).map((span) => ({
    ...cleanStyle({ ...span, ...patch }),
    text: span.text,
  }));
  const after = sliceSpans(base, range.end, fullText.length);

  return {
    spans: mergeAdjacentSpans([...before, ...target, ...after]),
    affectedRange: range,
  };
}

/**
 * Automatically applies bold/italic emphasis to natural writing cues without
 * requiring manual markdown syntax:
 * - Quoted phrases ("..." or “...”) -> italic
 * - #tags -> bold
 * - ALL-CAPS emphasis words (3+ letters, e.g. AMAZING, FINALLY) -> bold
 * - Exclamation emphasis (word!! or word!?) -> bold + italic
 */
export function autoFormatRichSpans(
  spans: RichTextSpan[],
  fullText: string,
  fallbackStyle?: RichTextStyle
): RichTextSpan[] {
  let next = ensureSpansForText(spans, fullText, fallbackStyle);
  if (!fullText) return next;

  const applyRange = (start: number, end: number, patch: Partial<RichTextStyle>) => {
    const before = sliceSpans(next, 0, start);
    const mid = sliceSpans(next, start, end).map((s) => ({
      ...cleanStyle({ ...s, ...patch }),
      text: s.text,
    }));
    const after = sliceSpans(next, end, fullText.length);
    next = mergeAdjacentSpans([...before, ...mid, ...after]);
  };

  // Quoted text -> italic
  const quoteRegex = /(["“])([^"”\n]{2,80})(["”])/g;
  let match: RegExpExecArray | null;
  while ((match = quoteRegex.exec(fullText)) !== null) {
    applyRange(match.index, match.index + match[0].length, { italic: true });
  }

  // #hashtags -> bold
  const tagRegex = /(^|\s)(#[A-Za-z0-9_]{2,32})/g;
  while ((match = tagRegex.exec(fullText)) !== null) {
    const start = match.index + match[1].length;
    applyRange(start, start + match[2].length, { bold: true });
  }

  // ALL-CAPS emphasis (3+ letters) -> bold
  const capsRegex = /\b([A-Z]{3,18})\b/g;
  while ((match = capsRegex.exec(fullText)) !== null) {
    applyRange(match.index, match.index + match[1].length, { bold: true });
  }

  // Double-exclamation emphasis -> bold + italic
  const exciteRegex = /(^|\s)(#?[A-Za-z0-9'’-]{2,30}[!?]{2,})/g;
  while ((match = exciteRegex.exec(fullText)) !== null) {
    const start = match.index + match[1].length;
    applyRange(start, start + match[2].length, {
      bold: true,
      italic: true,
    });
  }

  return next;
}

export function parseRichSpansFromMeta(
  metaJson: string | null | undefined,
  plainText: string
): RichTextSpan[] | undefined {
  if (!metaJson) return undefined;
  try {
    const parsed = JSON.parse(metaJson) as { richSpans?: unknown };
    if (!Array.isArray(parsed.richSpans) || parsed.richSpans.length === 0) {
      return undefined;
    }
    const valid: RichTextSpan[] = [];
    for (const item of parsed.richSpans) {
      if (item && typeof item === 'object' && typeof (item as RichTextSpan).text === 'string') {
        const s = item as RichTextSpan;
        valid.push({ ...cleanStyle(s), text: s.text });
      }
    }
    if (valid.length === 0 || spansToPlainText(valid) !== plainText) {
      return undefined;
    }
    return mergeAdjacentSpans(valid);
  } catch {
    return undefined;
  }
}

export function mergeRichSpansIntoMeta(
  existingMetaJson: string | null | undefined,
  spans: RichTextSpan[]
): string {
  let base: Record<string, unknown> = {};
  if (existingMetaJson) {
    try {
      const parsed = JSON.parse(existingMetaJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        base = { ...(parsed as Record<string, unknown>) };
      }
    } catch {
      base = {};
    }
  }
  const hasAnyCustomStyle = spans.some(
    (s) => s.fontId || s.inkColorId || s.penTipId || s.bold || s.italic || s.highlight
  );
  if (hasAnyCustomStyle) {
    base.richSpans = mergeAdjacentSpans(spans);
  } else {
    delete base.richSpans;
  }
  return JSON.stringify(base);
}
