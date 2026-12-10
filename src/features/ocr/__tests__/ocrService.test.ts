import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { buildJournalDocuments } from '@/src/features/insights/ragRetriever';
import { OcrService } from '../ocrService';
import { cleanOcrText, IOcrEngine, PlatformOcrEngine } from '@/src/platform/ocr';
import { IImageCompressor } from '@/src/platform/imageCompressor';
import * as FileSystem from 'expo-file-system/legacy';
import { NativeModules } from 'react-native';

describe('On-Device Photo OCR Pipeline & Search Integration', () => {
  let db: InMemoryDatabase;
  let repo: LocalMemoryRepository;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    repo = new LocalMemoryRepository(db);
    jest.clearAllMocks();
  });

  it('normalizes whitespace and strips noisy short lines cleanly', () => {
    const cleaned = cleanOcrText('  Starbucks Coffee \r\n\n  Total:   $12.50 \n a \n  Thank you! ');
    expect(cleaned).toBe('Starbucks Coffee\nTotal: $12.50\nThank you!');
  });

  it('downscales photo to 1280px, deletes temp file, saves ocr_text, and indexes for search', async () => {
    const now = new Date().toISOString();
    await repo.saveMemory({
      id: 'mem-ocr-1',
      owner_id: 'local_user',
      date: '2026-12-07',
      title: 'Coffee run',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    await repo.saveItem({
      id: 'item-photo-1',
      memory_id: 'mem-ocr-1',
      item_type: 'photo',
      text_content: 'Morning receipt',
      media_path: 'file:///app/photo-orig.jpg',
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    const mockCompress = jest.fn(async () => ({
      uri: 'file:///cache/resized-1280.jpg',
      width: 1280,
      height: 960,
      sizeBytes: 95000,
    }));
    const mockCompressor: IImageCompressor = { compressAsync: mockCompress };

    const mockOcr: IOcrEngine = {
      isAvailable: () => true,
      recognizeTextAsync: jest.fn(async (uri: string) => ({
        available: true,
        text: `Blue Bottle Coffee\nMatcha Latte   6.50\nScanned from ${uri}`,
        blocksCount: 3,
        engine: 'mlkit_native' as const,
      })),
    };

    const deleteSpy = jest.spyOn(FileSystem, 'deleteAsync').mockResolvedValue();

    const svc = new OcrService({
      localMemoryRepo: repo,
      ocr: mockOcr,
      compressor: mockCompressor,
    });

    const res = await svc.scanPhotoItem('item-photo-1', 'file:///app/photo-orig.jpg');

    expect(res.status).toBe('done');
    expect(res.text).toContain('Blue Bottle Coffee');
    expect(mockCompress).toHaveBeenCalledWith('file:///app/photo-orig.jpg', {
      maxWidth: 1280,
      quality: 0.78,
      format: 'jpeg',
    });
    expect(mockOcr.recognizeTextAsync).toHaveBeenCalledWith('file:///cache/resized-1280.jpg');
    expect(deleteSpy).toHaveBeenCalledWith('file:///cache/resized-1280.jpg', {
      idempotent: true,
    });

    const updatedItems = await repo.getItemsByMemoryId('mem-ocr-1');
    expect(updatedItems[0].ocr_status).toBe('done');
    expect(updatedItems[0].ocr_text).toContain('Matcha Latte');
    expect(updatedItems[0].ai_context).toContain('Blue Bottle Coffee');
    expect(updatedItems[0].ai_context).toContain('Coffee run');
    expect(res.aiContext).toBeTruthy();

    const memories = await repo.getAllMemories();
    const docs = buildJournalDocuments(
      memories,
      new Map([['mem-ocr-1', updatedItems]]),
    );
    expect(docs).toHaveLength(1);
    expect(docs[0].ocrText).toContain('Blue Bottle Coffee');
    expect(docs[0].ocrText).toContain('Coffee run');
  });

  it('passes (uri, "Latin") two-argument signature to Android ML Kit TextRecognition module', async () => {
    const recognizeSpy = jest.fn(async () => ({ text: 'Receipt total 19.00', blocks: [{}] }));
    const orig = NativeModules.TextRecognition;
    NativeModules.TextRecognition = { recognize: recognizeSpy };
    try {
      const engine = new PlatformOcrEngine();
      expect(engine.isAvailable()).toBe(true);
      const result = await engine.recognizeTextAsync('/data/user/0/cache/img.jpg');
      expect(recognizeSpy).toHaveBeenCalledWith('file:///data/user/0/cache/img.jpg', 'Latin');
      expect(result.available).toBe(true);
      expect(result.text).toBe('Receipt total 19.00');
    } finally {
      NativeModules.TextRecognition = orig;
    }
  });

  it('degrades gracefully without marking failed when native OCR is unavailable', async () => {
    const svc = new OcrService({
      localMemoryRepo: repo,
      ocr: {
        isAvailable: () => false,
        recognizeTextAsync: jest.fn(),
      },
    });

    const res = await svc.scanPhotoItem('missing-id', 'file:///photo.jpg');
    expect(res.status).toBe('unavailable');
    expect(res.text).toBe('');
  });
});
