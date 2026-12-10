import {
  localMemoryRepository,
  LocalMemoryRepository,
} from '@/src/features/memories/localMemoryRepository';
import { voiceAsr } from '@/src/platform/voiceAsr';

export interface VoiceTranscriptionJob {
  itemId: string;
  audioUri: string;
}

export class VoiceTranscriptionQueue {
  private isRunning = false;
  private listeners = new Set<() => void>();

  constructor(private repo: LocalMemoryRepository = localMemoryRepository) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const cb of this.listeners) {
      try {
        cb();
      } catch {
        // Ignore listener errors
      }
    }
  }

  async enqueueVoiceItem(itemId: string): Promise<void> {
    if (!voiceAsr.isSupported()) return;
    await this.repo.updateItemTranscript(itemId, null, 'pending');
    this.notify();
    void this.processPendingQueue();
  }

  async processPendingQueue(): Promise<{ processed: number; succeeded: number; failed: number }> {
    if (this.isRunning || !voiceAsr.isSupported()) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }
    const modelReady = await voiceAsr.isModelDownloaded();
    if (!modelReady) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    this.isRunning = true;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;

    try {
      const pending = await this.repo.getPendingVoiceItems();
      for (const item of pending) {
        if (!item.media_path) continue;
        processed++;
        await this.repo.updateItemTranscript(item.id, null, 'processing');
        const res = await voiceAsr.transcribeAudioAsync(item.media_path);
        if (res.error) {
          failed++;
          await this.repo.updateItemTranscript(item.id, null, 'failed');
        } else {
          succeeded++;
          await this.repo.updateItemTranscript(item.id, res.text || null, 'done');
        }
        this.notify();
      }
    } finally {
      this.isRunning = false;
    }

    return { processed, succeeded, failed };
  }
}

export const voiceTranscriptionQueue = new VoiceTranscriptionQueue();
