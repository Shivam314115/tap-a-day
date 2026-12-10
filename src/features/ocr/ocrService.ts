/**
 * On-Device Photo OCR Pipeline & Sequential Queue
 *
 * Optimizations for low-end mobile phones:
 * 1. Downscales high-res photos to maxWidth=1280px prior to OCR (~80% RAM drop)
 * 2. Deletes any temporary resized image immediately in `finally`
 * 3. Runs strictly 1 image at a time sequentially (FIFO) to prevent OOM spikes
 * 4. Persists cleaned `ocr_text` to SQLite so Search & RAG find text in receipts/notes
 */

import * as FileSystem from 'expo-file-system/legacy';
import {
  localMemoryRepository,
  LocalMemoryRepository,
  OcrStatusType,
} from '@/src/features/memories/localMemoryRepository';
import { IOcrEngine, ocrEngine } from '@/src/platform/ocr';
import { IImageCompressor, imageCompressor } from '@/src/platform/imageCompressor';
import { getDeviceAiCapabilities } from '@/src/platform/deviceCapabilities';
import { generateImageContext } from './imageContextGenerator';

export interface ScanPhotoResult {
  itemId: string;
  status: OcrStatusType | 'unavailable';
  text: string;
  aiContext?: string | null;
  blocksCount: number;
  error?: string;
}

export interface BatchScanSummary {
  totalQueued: number;
  succeeded: number;
  unavailable: number;
  failed: number;
}

export interface OcrServiceOptions {
  localMemoryRepo?: LocalMemoryRepository;
  ocr?: IOcrEngine;
  compressor?: IImageCompressor;
}

export class OcrService {
  private localMemoryRepo: LocalMemoryRepository;
  private ocr: IOcrEngine;
  private compressor: IImageCompressor;

  private queue: { itemId: string; imageUri: string }[] = [];
  private isProcessing = false;

  constructor(options: OcrServiceOptions = {}) {
    this.localMemoryRepo = options.localMemoryRepo ?? localMemoryRepository;
    this.ocr = options.ocr ?? ocrEngine;
    this.compressor = options.compressor ?? imageCompressor;
  }

  /**
   * Scans a single photo item immediately, downscaling first if needed.
   */
  async scanPhotoItem(itemId: string, imageUri: string): Promise<ScanPhotoResult> {
    if (!this.ocr.isAvailable()) {
      return {
        itemId,
        status: 'unavailable',
        text: '',
        blocksCount: 0,
        error: 'Native OCR requires an Android/iOS Dev Build with ML Kit linked.',
      };
    }

    const caps = getDeviceAiCapabilities();
    let scaledUri: string | null = null;

    try {
      let targetUri = imageUri;
      try {
        const resized = await this.compressor.compressAsync(imageUri, {
          maxWidth: caps.maxOcrWidth,
          quality: 0.78,
          format: 'jpeg',
        });
        if (resized.uri && resized.uri !== imageUri) {
          scaledUri = resized.uri;
          targetUri = resized.uri;
        }
      } catch {
        // Fallback cleanly to original URI if resize fails
      }

      const result = await this.ocr.recognizeTextAsync(targetUri);

      if (!result.available) {
        return {
          itemId,
          status: 'unavailable',
          text: '',
          blocksCount: 0,
          error: result.error,
        };
      }

      if (result.error) {
        await this.localMemoryRepo.updateItemOcr(itemId, null, 'failed');
        return {
          itemId,
          status: 'failed',
          text: '',
          blocksCount: 0,
          error: result.error,
        };
      }

      const cleaned = result.text.trim();

      let aiContext: string | null = null;
      try {
        const photoItem = await this.localMemoryRepo.getItemById(itemId);
        if (photoItem) {
          const [dayMem, siblings] = await Promise.all([
            this.localMemoryRepo.getMemoryById(photoItem.memory_id),
            this.localMemoryRepo.getItemsByMemoryId(photoItem.memory_id),
          ]);
          aiContext = await generateImageContext({
            photoCaption: photoItem.text_content,
            ocrText: cleaned,
            memory: dayMem,
            siblingItems: siblings,
          });
        }
      } catch {
        // Note-aware context is optional enrichment
      }

      await this.localMemoryRepo.updateItemOcr(
        itemId,
        cleaned.length > 0 ? cleaned : null,
        'done',
        aiContext,
      );

      return {
        itemId,
        status: 'done',
        text: cleaned,
        aiContext,
        blocksCount: result.blocksCount,
      };
    } catch (err: any) {
      await this.localMemoryRepo.updateItemOcr(itemId, null, 'failed').catch(() => {});
      return {
        itemId,
        status: 'failed',
        text: '',
        blocksCount: 0,
        error: err?.message || 'OCR scan failed',
      };
    } finally {
      if (scaledUri) {
        await FileSystem.deleteAsync(scaledUri, { idempotent: true }).catch(() => {});
      }
    }
  }

  /**
   * Queues a photo for sequential non-blocking background OCR.
   * Never throws or delays photo saving.
   */
  enqueuePhoto(itemId: string, imageUri: string): void {
    if (!this.ocr.isAvailable()) return;
    if (this.queue.some((q) => q.itemId === itemId)) return;

    this.queue.push({ itemId, imageUri });
    if (!this.isProcessing) {
      void this.drainQueue();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      while (this.queue.length > 0) {
        const next = this.queue.shift();
        if (!next) continue;
        await this.scanPhotoItem(next.itemId, next.imageUri);
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Sequentially scans all photo items that have not been indexed yet.
   */
  async scanAllUnindexedPhotos(
    onProgress?: (completed: number, total: number) => void,
  ): Promise<BatchScanSummary> {
    const pending = await this.localMemoryRepo.getUnindexedPhotoItems();
    const summary: BatchScanSummary = {
      totalQueued: pending.length,
      succeeded: 0,
      unavailable: 0,
      failed: 0,
    };

    if (pending.length === 0) return summary;

    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      if (!item.media_path) {
        summary.failed++;
        continue;
      }
      const res = await this.scanPhotoItem(item.id, item.media_path);
      if (res.status === 'done') summary.succeeded++;
      else if (res.status === 'unavailable') {
        summary.unavailable += pending.length - i;
        onProgress?.(pending.length, pending.length);
        break;
      } else {
        summary.failed++;
      }
      onProgress?.(i + 1, pending.length);
    }

    return summary;
  }
}

export const ocrService = new OcrService();
