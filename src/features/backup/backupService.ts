import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { getCloudTierStatus, isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { localMediaManager } from '@/src/features/media/localMediaManager';
import { PLANS } from '@/src/config/plans';

export interface BackupStatus {
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  photoCount: number;
  videoCount: number;
  voiceCount: number;
  galleryLinkedCount: number;
  photosBytes: number;
  videosBytes: number;
  voiceBytes: number;
  memoryCount: number;
  pendingSyncCount: number;
  lastSyncAt: Date | null;
  isSyncing: boolean;
  cloudSyncEnabled: boolean;
  cloudTierStatus: 'local_only' | 'coming_soon' | 'active';
}

/**
 * Returns local-first device storage metrics alongside future Paid Cloud Tier state.
 */
export async function getBackupStatus(): Promise<BackupStatus> {
  const [breakdown, totalUploadBytes, uploads, memories, pendingSyncCount] =
    await Promise.all([
      localMediaManager.getLocalStorageBreakdown(),
      photoUploadRepository.getTotalStorageUsed(),
      photoUploadRepository.getAllUploads(),
      localMemoryRepository.getAllMemories(),
      syncQueueRepository.getQueueLength(),
    ]);

  const usedBytes = breakdown.appFolderBytes > 0 ? breakdown.appFolderBytes : totalUploadBytes;
  const cloudSyncEnabled = isCloudSyncEnabled();
  const limitBytes = cloudSyncEnabled ? PLANS.plus.photoBytes : PLANS.free.photoBytes;
  const percentUsed =
    limitBytes > 0 ? Math.min(100, (usedBytes / limitBytes) * 100) : 0;

  return {
    usedBytes,
    limitBytes,
    percentUsed: Number(percentUsed.toFixed(1)),
    photoCount: breakdown.appPhotoCount || uploads.length,
    videoCount: breakdown.appVideoCount,
    voiceCount: breakdown.appVoiceCount,
    galleryLinkedCount: breakdown.galleryLinkedCount,
    photosBytes: breakdown.photosBytes,
    videosBytes: breakdown.videosBytes,
    voiceBytes: breakdown.voiceBytes,
    memoryCount: memories.length,
    pendingSyncCount,
    lastSyncAt: syncWorker.getLastSyncAt(),
    isSyncing: syncWorker.getIsSyncing(),
    cloudSyncEnabled,
    cloudTierStatus: getCloudTierStatus(),
  };
}

/**
 * Triggers manual sync only if Paid Cloud Sync is active; otherwise refreshes local stats.
 */
export async function triggerManualSync(): Promise<BackupStatus> {
  if (isCloudSyncEnabled()) {
    await syncWorker.triggerSync();
  }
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
