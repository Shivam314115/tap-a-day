import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { PLANS } from '@/src/config/plans';

export interface BackupStatus {
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  photoCount: number;
  memoryCount: number;
  pendingSyncCount: number;
  lastSyncAt: Date | null;
  isSyncing: boolean;
}

/**
 * Returns exact numbers matching the local and cloud database (T12.2 AC).
 */
export async function getBackupStatus(): Promise<BackupStatus> {
  const [usedBytes, uploads, memories, pendingSyncCount] = await Promise.all([
    photoUploadRepository.getTotalStorageUsed(),
    photoUploadRepository.getAllUploads(),
    localMemoryRepository.getAllMemories(),
    syncQueueRepository.getQueueLength(),
  ]);

  const limitBytes = PLANS.free.photoBytes;
  const percentUsed =
    limitBytes > 0 ? Math.min(100, (usedBytes / limitBytes) * 100) : 0;

  return {
    usedBytes,
    limitBytes,
    percentUsed: Number(percentUsed.toFixed(1)),
    photoCount: uploads.length,
    memoryCount: memories.length,
    pendingSyncCount,
    lastSyncAt: syncWorker.getLastSyncAt(),
    isSyncing: syncWorker.getIsSyncing(),
  };
}

/**
 * Triggers manual cloud sync via sync worker.
 */
export async function triggerManualSync(): Promise<BackupStatus> {
  await syncWorker.triggerSync();
  return getBackupStatus();
}

/**
 * Formats byte counts into human-readable strings (e.g. "12.4 MB").
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
