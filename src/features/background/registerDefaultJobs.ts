import { backgroundJobQueue } from './backgroundJobQueue';
import { ocrService } from '@/src/features/ocr/ocrService';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { generatePhotoThumbnail } from '@/src/features/media/localMediaManager';
import { voiceAsr } from '@/src/platform/voiceAsr';
import { colorCacheRepository } from '@/src/features/exports/yearColorsAndPdf';
import { rebuildFtsIndex, syncMemoryFts } from '@/src/features/insights/ftsIndex';

let registered = false;

export function registerDefaultBackgroundJobs(): void {
  if (registered) return;
  registered = true;

  backgroundJobQueue.registerHandler('ocr', async (job, payload) => {
    const uri = typeof payload?.imageUri === 'string' ? payload.imageUri : null;
    const item = uri ? null : await localMemoryRepository.getItemById(job.entity_id);
    const targetUri = uri ?? item?.media_path;
    if (!targetUri) return;
    await ocrService.scanPhotoItem(job.entity_id, targetUri);
  });

  backgroundJobQueue.registerHandler('thumbnail', async (job, payload) => {
    const item = await localMemoryRepository.getItemById(job.entity_id);
    const sourceUri =
      (typeof payload?.imageUri === 'string' ? payload.imageUri : null) ?? item?.media_path;
    if (!sourceUri) return;
    if (item?.thumbnail_path) return;

    const thumbPath = await generatePhotoThumbnail(sourceUri, job.entity_id);
    if (thumbPath && item) {
      await localMemoryRepository.saveItem({
        ...item,
        thumbnail_path: thumbPath,
        updated_at: new Date().toISOString(),
      });
    }
  });

  backgroundJobQueue.registerHandler('transcription', async (job) => {
    if (!voiceAsr.isSupported()) return;
    const ready = await voiceAsr.isModelDownloaded();
    if (!ready) return;
    const item = await localMemoryRepository.getItemById(job.entity_id);
    if (!item?.media_path) return;
    const res = await voiceAsr.transcribeAudioAsync(item.media_path);
    if (res.error) {
      throw new Error(res.error);
    }
    await localMemoryRepository.updateItemTranscript(job.entity_id, res.text || null, 'done');
  });

  backgroundJobQueue.registerHandler('color_extraction', async (job) => {
    const item = await localMemoryRepository.getItemById(job.entity_id);
    if (!item) return;
    const memory = await localMemoryRepository.getMemoryById(item.memory_id);
    if (!memory) return;
    await colorCacheRepository.getOrComputeColorForItem(item, memory.date, memory.mood);
  });

  backgroundJobQueue.registerHandler('fts_reindex', async (job) => {
    if (job.entity_id === '__all__') {
      await rebuildFtsIndex(localMemoryRepository.getDatabase());
    } else {
      await syncMemoryFts(localMemoryRepository.getDatabase(), job.entity_id);
    }
  });
}
