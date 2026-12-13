import {
  applyStyleToSelectionOrWord,
  applyTextDiff,
  autoFormatRichSpans,
  mergeRichSpansIntoMeta,
  parseRichSpansFromMeta,
  spansToPlainText,
  type RichTextSpan,
} from '../richText';

describe('richText per-word styling & auto bold/italic', () => {
  it('applies active style only to newly typed characters without changing existing words', () => {
    const initial: RichTextSpan[] = [{ text: 'Hello ', fontId: 'indie_flower', inkColorId: 'black' }];
    const next = applyTextDiff(initial, 'Hello ', 'Hello world', {
      fontId: 'lora_editorial',
      inkColorId: 'pink',
      bold: true,
    });

    expect(spansToPlainText(next)).toBe('Hello world');
    expect(next).toHaveLength(2);
    expect(next[0]).toEqual({
      text: 'Hello ',
      fontId: 'indie_flower',
      inkColorId: 'black',
    });
    expect(next[1]).toEqual({
      text: 'world',
      fontId: 'lora_editorial',
      inkColorId: 'pink',
      bold: true,
    });
  });

  it('applies font/color/bold/italic only to the word under cursor or selection', () => {
    const text = 'Coffee with Maya';
    const initial: RichTextSpan[] = [{ text, fontId: 'indie_flower', inkColorId: 'black' }];
    // Caret inside "Maya" (index 14)
    const { spans, affectedRange } = applyStyleToSelectionOrWord(
      initial,
      text,
      14,
      14,
      { inkColorId: 'violet', fontId: 'typewriter_mono', italic: true }
    );

    expect(affectedRange).toEqual({ start: 12, end: 16 });
    expect(spans).toHaveLength(2);
    expect(spans[0].text).toBe('Coffee with ');
    expect(spans[0].inkColorId).toBe('black');
    expect(spans[1]).toEqual({
      text: 'Maya',
      fontId: 'typewriter_mono',
      inkColorId: 'violet',
      italic: true,
    });
  });

  it('auto-formats quotes, hashtags, ALL CAPS, and double exclamations without manual markdown', () => {
    const text = 'FINALLY finished "midnight draft" #proud!!';
    const formatted = autoFormatRichSpans([{ text }], text);

    const finallySpan = formatted.find((s) => s.text === 'FINALLY');
    const quoteSpan = formatted.find((s) => s.text === '"midnight draft"');
    const tagSpan = formatted.find((s) => s.text.includes('#proud!!'));

    expect(finallySpan?.bold).toBe(true);
    expect(quoteSpan?.italic).toBe(true);
    expect(tagSpan?.bold).toBe(true);
    expect(tagSpan?.italic).toBe(true);
  });

  it('round-trips richSpans through item_meta JSON safely', () => {
    const spans: RichTextSpan[] = [
      { text: 'Good ', fontId: 'indie_flower' },
      { text: 'morning', fontId: 'lora_editorial', bold: true, inkColorId: 'blue' },
    ];
    const meta = mergeRichSpansIntoMeta(JSON.stringify({ fontId: 'indie_flower' }), spans);
    const parsed = parseRichSpansFromMeta(meta, 'Good morning');

    expect(parsed).toEqual(spans);
    expect(JSON.parse(meta).fontId).toBe('indie_flower');
  });
});
