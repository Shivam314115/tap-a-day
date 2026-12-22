import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  buildMemoryBookPdfBytes,
  buildPageCardSpec,
  buildPhotoDumpSlides,
  buildReceiptDayDocument,
  buildYearColorGrid,
  ColorCacheRepository,
  decodePngRgba,
  encodeRgbaToPng,
  extractDominantRgbFromRgba,
  hasWatermarkFreeEntitlement,
  MAX_PHOTO_DUMP_SLIDES,
  renderPageCardPngBytes,
  renderReceiptDayPngBytes,
  renderYearInColorsPosterPng,
} from '../index';

function makeMemory(id: string, date: string, mood: string | null = 'happy'): LocalMemory {
  return {
    id,
    owner_id: 'local-user',
    date,
    title: `Day ${date}`,
    mood,
    place_name: 'Cafe Flora',
    is_highlight: false,
    sync_status: 'synced',
    created_at: `${date}T10:00:00Z`,
    updated_at: `${date}T10:00:00Z`,
  };
}

function makeItem(id: string, memoryId: string, itemType: 'text' | 'photo', text: string): LocalMemoryItem {
  return {
    id,
    memory_id: memoryId,
    item_type: itemType,
    text_content: text,
    media_path: itemType === 'photo' ? `file:///photos/${id}.jpg` : null,
    latitude: null,
    longitude: null,
    place_name: null,
    order_index: 0,
    sync_status: 'synced',
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
  };
}

describe('Phase 5 Shareable Exports Suite (5.1–5.5)', () => {
  it('5.1 builds 9:16 Page Card PNG with text blur and Plus-only watermark removal', () => {
    const mem = makeMemory('m1', '2026-12-08', 'grateful');
    const items = [makeItem('i1', 'm1', 'text', 'Secret evening journal entry.')];

    const freeCard = buildPageCardSpec({
      memory: mem,
      items,
      blurText: true,
      hideWatermark: true,
      hasPlusEntitlement: false,
    });
    expect(freeCard.aspectRatio).toBe('9:16');
    expect(freeCard.isTextBlurred).toBe(true);
    expect(freeCard.bodyPreview).not.toContain('Secret evening');
    expect(freeCard.showWatermark).toBe(true); // Cannot hide watermark without Plus

    const plusCard = buildPageCardSpec({
      memory: mem,
      items,
      blurText: false,
      hideWatermark: true,
      hasPlusEntitlement: true,
    });
    expect(plusCard.showWatermark).toBe(false);
    expect(plusCard.bodyPreview).toContain('Secret evening');

    const png = renderPageCardPngBytes(freeCard);
    expect(png[0]).toBe(137);
    expect(png[1]).toBe(80);
    expect(png[2]).toBe(78);
    expect(png[3]).toBe(71);
  });

  it('5.2 clamps Photo Dump slides to 10 with editable captions and 5.3 builds Receipt Day', () => {
    const photos = Array.from({ length: 14 }, (_, idx) => ({
      itemId: `ph-${idx}`,
      uri: `file:///p${idx}.jpg`,
      caption: `Slide ${idx + 1}`,
      date: '2026-12-08',
    }));
    const slides = buildPhotoDumpSlides(photos);
    expect(slides).toHaveLength(MAX_PHOTO_DUMP_SLIDES);
    expect(slides[9].slideNumber).toBe(10);

    const receiptFree = buildReceiptDayDocument({
      memory: makeMemory('m2', '2026-12-08', 'happy'),
      items: [makeItem('t1', 'm2', 'text', 'Five bright words written here.')],
      tasks: [],
      tags: ['journal'],
      hasPlusEntitlement: false,
    });
    expect(receiptFree.header).toContain('RECEIPT');
    expect(receiptFree.lines.find((l) => l.left === 'WORDS WRITTEN')?.right).toBe('5');
    expect(receiptFree.showWatermark).toBe(true);
    expect(receiptFree.watermarkText).toBe('Tap a Day');
    const receiptPng = renderReceiptDayPngBytes(receiptFree);
    expect(receiptPng[0]).toBe(137);

    const receiptLifetime = buildReceiptDayDocument({
      memory: makeMemory('m2', '2026-12-08', 'happy'),
      items: [],
      tasks: [],
      tags: [],
      hasPlusEntitlement: true,
    });
    expect(receiptLifetime.showWatermark).toBe(false);

    expect(hasWatermarkFreeEntitlement('free')).toBe(false);
    expect(hasWatermarkFreeEntitlement('plus')).toBe(true);
    expect(hasWatermarkFreeEntitlement('lifetime_local')).toBe(true);
  });

  it('5.4 decodes PNG pixels, extracts dominant color, caches in local_photo_colors, and generates Year poster PNG', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const cacheRepo = new ColorCacheRepository(db);

    // Encode a synthetic bright teal 4x4 PNG and decode it back
    const rgba = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      rgba[i * 4] = 32;
      rgba[i * 4 + 1] = 178;
      rgba[i * 4 + 2] = 170;
      rgba[i * 4 + 3] = 255;
    }
    const png = encodeRgbaToPng(4, 4, rgba);
    const decoded = decodePngRgba(png);
    expect(decoded).not.toBeNull();
    const dom = extractDominantRgbFromRgba(decoded!.rgba);
    expect(dom.r).toBe(32);
    expect(dom.g).toBe(178);
    expect(dom.b).toBe(170);

    await cacheRepo.getOrComputeColorForItem(
      makeItem('color-item-1', 'mc1', 'text', 'fall back'),
      '2026-07-04',
      'happy',
    );
    const cached = await cacheRepo.listColorsForYear(2026);
    expect(cached).toHaveLength(1);

    const grid = buildYearColorGrid({
      year: 2026,
      memories: [makeMemory('mc1', '2026-07-04', 'happy')],
      itemsByMemoryId: new Map(),
      cachedColors: cached,
      sealedMemoryIds: new Set(),
    });
    const posterPng = renderYearInColorsPosterPng(2026, grid);
    expect(posterPng[0]).toBe(137);
  });

  it('5.5 builds valid local A5 Memory Book PDF excluding sealed capsules', () => {
    const mVisible = makeMemory('pdf-1', '2026-05-01', 'happy');
    const mSealed = makeMemory('pdf-sealed', '2026-05-02', 'calm');
    const { pdfBytes, includedCount } = buildMemoryBookPdfBytes({
      title: 'Spring Book',
      startDate: '2026-05-01',
      endDate: '2026-05-31',
      memories: [mVisible, mSealed],
      itemsByMemoryId: new Map([
        ['pdf-1', [makeItem('pi-1', 'pdf-1', 'text', 'Blossoms on the hillside.')]],
        ['pdf-sealed', [makeItem('pi-2', 'pdf-sealed', 'text', 'Hidden capsule note.')]],
      ]),
      sealedMemoryIds: new Set(['pdf-sealed']),
    });

    expect(includedCount).toBe(1);
    const header = String.fromCharCode(...pdfBytes.slice(0, 8));
    const tail = String.fromCharCode(...pdfBytes.slice(pdfBytes.length - 5));
    expect(header).toBe('%PDF-1.4');
    expect(tail).toBe('%%EOF');
  });
});
