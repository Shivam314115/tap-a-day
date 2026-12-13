import {
  PhotoUploadRepository,
  photoUploadRepository,
  LocalMediaUpload,
} from './photoUploadRepository';
import {
  LocalMemoryRepository,
  localMemoryRepository,
  MediaSourceType,
} from '@/src/features/memories/localMemoryRepository';
import {
  SyncQueueRepository,
  syncQueueRepository,
} from '@/src/features/sync/syncQueueRepository';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { localMediaManager } from '@/src/features/media/localMediaManager';
import { ocrService } from '@/src/features/ocr/ocrService';
import { backgroundJobQueue } from '@/src/features/background/backgroundJobQueue';
import {
  IImageCompressor,
  imageCompressor,
} from '@/src/platform/imageCompressor';
import { INetworkService, networkService } from '@/src/platform/network';
import { crypto } from '@/src/platform/crypto';
import { buildMediaStoragePath, uploadMediaFile } from '@/src/lib/storage';
import { canAddPhoto, canAddVideo, canAddVoice, PlanType } from '@/src/config/plans';

export interface QueuePhotoInput {
  ownerId: string;
  memoryId: string;
  uri: string;
  caption?: string | null;
  plan?: PlanType;
  origin?: 'camera' | 'gallery';
  assetId?: string | null;
  fileSize?: number;
  mimeType?: string;
}

export interface QueuePhotoResult {
  success: boolean;
  itemId?: string;
  uploadId?: string;
  storagePath?: string;
  localUri?: string;
  mediaSource?: MediaSourceType;
  error?: string;
}

export interface QueueVideoInput {
  ownerId: string;
  memoryId: string;
  uri: string;
  durationSec?: number | null;
  caption?: string | null;
  plan?: PlanType;
  origin?: 'camera' | 'gallery';
  assetId?: string | null;
  fileSize?: number;
  mimeType?: string;
}

export interface QueueVideoResult {
  success: boolean;
  itemId?: string;
  uploadId?: string;
  localUri?: string;
  thumbnailPath?: string | null;
  mediaSource?: MediaSourceType;
  error?: string;
}

export interface QueueVoiceInput {
  ownerId: string;
  memoryId: string;
  uri: string;
  durationSec: number;
  caption?: string | null;
  plan?: PlanType;
}

export interface QueueVoiceResult {
  success: boolean;
  itemId?: string;
  uploadId?: string;
  storagePath?: string;
  localUri?: string;
  error?: string;
}

export type PhotoQueueListener = () => void;

export type MediaUploader = (
  path: string,
  localUri: string,
) => Promise<{ error: Error | null }>;

export interface PhotoUploadQueueOptions {
  uploadRepo?: PhotoUploadRepository;
  localMemoryRepo?: LocalMemoryRepository;
  syncQueueRepo?: SyncQueueRepository;
  compressor?: IImageCompressor;
  network?: INetworkService;
  uploader?: MediaUploader;
  cloudUploadEnabled?: boolean;
}

export class PhotoUploadQueue {
  private uploadRepo: PhotoUploadRepository;
  private localMemoryRepo: LocalMemoryRepository;
  private syncQueueRepo: SyncQueueRepository;
  private compressor: IImageCompressor;
  private network: INetworkService;
  private uploader: MediaUploader;
  private cloudUploadEnabled: boolean;

  private isProcessing = false;
  private hasPendingRun = false;
  private listeners = new Set<PhotoQueueListener>();
  private networkUnsubscribe: (() => void) | null = null;
  private isStarted = false;

  constructor(options: PhotoUploadQueueOptions = {}) {
    this.uploadRepo = options.uploadRepo ?? photoUploadRepository;
    this.localMemoryRepo = options.localMemoryRepo ?? localMemoryRepository;
    this.syncQueueRepo = options.syncQueueRepo ?? syncQueueRepository;
    this.compressor = options.compressor ?? imageCompressor;
    this.network = options.network ?? networkService;
    this.uploader = options.uploader ?? uploadMediaFile;
    this.cloudUploadEnabled = options.cloudUploadEnabled ?? isCloudSyncEnabled();
  }

  start(): void {
    if (!this.cloudUploadEnabled || this.isStarted) return;
    this.isStarted = true;

    this.networkUnsubscribe = this.network.onNetworkChange((status) => {
      if (status.isConnected && status.isInternetReachable !== false) {
        void this.processQueue();
      }
    });

    void this.processQueue();
  }

  stop(): void {
    if (!this.isStarted) return;
    this.isStarted = false;

    if (this.networkUnsubscribe) {
      this.networkUnsubscribe();
      this.networkUnsubscribe = null;
    }
  }

  subscribe(listener: PhotoQueueListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Safe notification
      }
    }
  }

  async queuePhoto(input: QueuePhotoInput): Promise<QueuePhotoResult> {
    const {
      ownerId,
      memoryId,
      uri,
      caption,
      plan = 'free',
      origin = 'camera',
      assetId,
      fileSize,
      mimeType,
    } = input;

    const itemId = crypto.generateUUID();
    const uploadId = crypto.generateUUID();
    const storagePath = buildMediaStoragePath(ownerId, memoryId, itemId, 'jpg');
    const now = new Date().toISOString();

    if (!this.cloudUploadEnabled) {
      const descriptor =
        origin === 'gallery'
          ? await localMediaManager.attachGalleryPhoto({
              uri,
              assetId,
              fileSize,
              mimeType,
            })
          : await localMediaManager.saveCapturedPhoto(uri, itemId);

      await this.localMemoryRepo.saveItem({
        id: itemId,
        memory_id: memoryId,
        item_type: 'photo',
        text_content: caption?.trim() || null,
        media_path: descriptor.uri,
        latitude: null,
        longitude: null,
        place_name: null,
        duration_sec: null,
        size_bytes: descriptor.sizeBytes,
        mime_type: descriptor.mimeType,
        media_source: descriptor.mediaSource,
        external_asset_id: descriptor.externalAssetId,
        thumbnail_path: null,
        sha256: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });

      await this.uploadRepo.insertUpload({
        id: uploadId,
        item_id: itemId,
        memory_id: memoryId,
        local_uri: descriptor.uri,
        storage_path: storagePath,
        status: 'local',
        size_bytes: descriptor.sizeBytes,
        error: null,
        created_at: now,
        updated_at: now,
      });

      // Non-blocking sequential background OCR + persistent thumbnail & color extraction jobs
      ocrService.enqueuePhoto(itemId, descriptor.uri);
      void backgroundJobQueue
        .enqueue({ jobType: 'thumbnail', entityId: itemId, payload: { imageUri: descriptor.uri } })
        .catch(() => {});
      void backgroundJobQueue
        .enqueue({ jobType: 'color_extraction', entityId: itemId })
        .catch(() => {});

      this.notify();
      return {
        success: true,
        itemId,
        uploadId,
        storagePath,
        localUri: descriptor.uri,
        mediaSource: descriptor.mediaSource,
      };
    }

    // Cloud-enabled path (reserved for future Paid Cloud Sync Tier)
    const usedBytes = await this.uploadRepo.getTotalStorageUsed();
    const initialCheck = canAddPhoto(plan, usedBytes, 180 * 1024);
    if (!initialCheck.allowed) {
      return {
        success: false,
        error: initialCheck.gentleMessage,
      };
    }

    const compressed = await this.compressor.compressAsync(uri, {
      maxWidth: 1920,
      quality: 0.75,
    });

    const exactCheck = canAddPhoto(plan, usedBytes, compressed.sizeBytes);
    if (!exactCheck.allowed) {
      return {
        success: false,
        error: exactCheck.gentleMessage,
      };
    }

    await this.localMemoryRepo.saveItem({
      id: itemId,
      memory_id: memoryId,
      item_type: 'photo',
      text_content: caption?.trim() || null,
      media_path: compressed.uri,
      latitude: null,
      longitude: null,
      place_name: null,
      duration_sec: null,
      size_bytes: compressed.sizeBytes,
      mime_type: 'image/jpeg',
      media_source: 'app_folder',
      external_asset_id: assetId ?? null,
      thumbnail_path: null,
      sha256: null,
      order_index: 0,
      sync_status: 'pending_insert',
      created_at: now,
      updated_at: now,
    });

    await this.uploadRepo.insertUpload({
      id: uploadId,
      item_id: itemId,
      memory_id: memoryId,
      local_uri: compressed.uri,
      storage_path: storagePath,
      status: 'pending',
      size_bytes: compressed.sizeBytes,
      error: null,
      created_at: now,
      updated_at: now,
    });

    this.notify();
    void this.processQueue();

    return {
      success: true,
      itemId,
      uploadId,
      storagePath,
      localUri: compressed.uri,
      mediaSource: 'app_folder',
    };
  }

  async queueVideo(input: QueueVideoInput): Promise<QueueVideoResult> {
    const {
      ownerId,
      memoryId,
      uri,
      durationSec = null,
      caption,
      plan = 'free',
      origin = 'camera',
      assetId,
      fileSize,
      mimeType,
    } = input;

    if (this.cloudUploadEnabled && typeof durationSec === 'number') {
      const check = canAddVideo(plan, durationSec);
      if (!check.allowed) {
        return {
          success: false,
          error: check.gentleMessage,
        };
      }
    }

    const itemId = crypto.generateUUID();
    const uploadId = crypto.generateUUID();
    const now = new Date().toISOString();

    const descriptor =
      origin === 'gallery'
        ? await localMediaManager.attachGalleryVideo({
            uri,
            assetId,
            durationSec,
            fileSize,
            mimeType,
            itemId,
          })
        : await localMediaManager.saveCapturedVideo(uri, durationSec, itemId);

    const ext = descriptor.mimeType === 'video/quicktime' ? 'mov' : 'mp4';
    const storagePath = buildMediaStoragePath(ownerId, memoryId, itemId, ext);

    await this.localMemoryRepo.saveItem({
      id: itemId,
      memory_id: memoryId,
      item_type: 'video',
      text_content: caption?.trim() || null,
      media_path: descriptor.uri,
      latitude: null,
      longitude: null,
      place_name: null,
      duration_sec: descriptor.durationSec,
      size_bytes: descriptor.sizeBytes,
      mime_type: descriptor.mimeType,
      media_source: descriptor.mediaSource,
      external_asset_id: descriptor.externalAssetId,
      thumbnail_path: descriptor.thumbnailPath,
      sha256: null,
      order_index: 0,
      sync_status: this.cloudUploadEnabled ? 'pending_insert' : 'synced',
      created_at: now,
      updated_at: now,
    });

    await this.uploadRepo.insertUpload({
      id: uploadId,
      item_id: itemId,
      memory_id: memoryId,
      local_uri: descriptor.uri,
      storage_path: storagePath,
      status: this.cloudUploadEnabled ? 'pending' : 'local',
      size_bytes: descriptor.sizeBytes,
      error: null,
      created_at: now,
      updated_at: now,
    });

    this.notify();
    if (this.cloudUploadEnabled) {
      void this.processQueue();
    }

    return {
      success: true,
      itemId,
      uploadId,
      localUri: descriptor.uri,
      thumbnailPath: descriptor.thumbnailPath,
      mediaSource: descriptor.mediaSource,
    };
  }

  async queueVoiceNote(input: QueueVoiceInput): Promise<QueueVoiceResult> {
    const { ownerId, memoryId, uri, durationSec, caption, plan = 'free' } = input;

    if (this.cloudUploadEnabled) {
      const check = canAddVoice(plan, durationSec);
      if (!check.allowed) {
        return {
          success: false,
          error: check.gentleMessage,
        };
      }
    }

    const itemId = crypto.generateUUID();
    const uploadId = crypto.generateUUID();
    const storagePath = buildMediaStoragePath(ownerId, memoryId, itemId, 'm4a');
    const now = new Date().toISOString();

    if (!this.cloudUploadEnabled) {
      const descriptor = await localMediaManager.saveCapturedVoice(uri, durationSec, itemId);

      await this.localMemoryRepo.saveItem({
        id: itemId,
        memory_id: memoryId,
        item_type: 'voice',
        text_content: caption?.trim() || null,
        media_path: descriptor.uri,
        latitude: null,
        longitude: null,
        place_name: null,
        duration_sec: durationSec,
        size_bytes: descriptor.sizeBytes,
        mime_type: descriptor.mimeType,
        media_source: 'app_folder',
        external_asset_id: null,
        thumbnail_path: null,
        sha256: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });

      await this.uploadRepo.insertUpload({
        id: uploadId,
        item_id: itemId,
        memory_id: memoryId,
        local_uri: descriptor.uri,
        storage_path: storagePath,
        status: 'local',
        size_bytes: descriptor.sizeBytes,
        error: null,
        created_at: now,
        updated_at: now,
      });

      // Non-blocking sequential background OCR + persistent thumbnail & color extraction jobs
      ocrService.enqueuePhoto(itemId, descriptor.uri);
      void backgroundJobQueue
        .enqueue({ jobType: 'thumbnail', entityId: itemId, payload: { imageUri: descriptor.uri } })
        .catch(() => {});
      void backgroundJobQueue
        .enqueue({ jobType: 'color_extraction', entityId: itemId })
        .catch(() => {});

      this.notify();
      return {
        success: true,
        itemId,
        uploadId,
        storagePath,
        localUri: descriptor.uri,
      };
    }

    const sizeBytes = Math.round(durationSec * 16 * 1024);

    await this.localMemoryRepo.saveItem({
      id: itemId,
      memory_id: memoryId,
      item_type: 'voice',
      text_content: caption?.trim() || null,
      media_path: uri,
      latitude: null,
      longitude: null,
      place_name: null,
      duration_sec: durationSec,
      size_bytes: sizeBytes,
      mime_type: 'audio/mp4',
      media_source: 'app_folder',
      external_asset_id: null,
      thumbnail_path: null,
      sha256: null,
      order_index: 0,
      sync_status: 'pending_insert',
      created_at: now,
      updated_at: now,
    });

    await this.uploadRepo.insertUpload({
      id: uploadId,
      item_id: itemId,
      memory_id: memoryId,
      local_uri: uri,
      storage_path: storagePath,
      status: 'pending',
      size_bytes: sizeBytes,
      error: null,
      created_at: now,
      updated_at: now,
    });

    this.notify();
    void this.processQueue();

    return {
      success: true,
      itemId,
      uploadId,
      storagePath,
      localUri: uri,
    };
  }

  async retryUpload(uploadId: string): Promise<void> {
    if (!this.cloudUploadEnabled) return;
    const upload = await this.uploadRepo.getUploadById(uploadId);
    if (!upload) return;

    await this.uploadRepo.updateStatus(uploadId, 'pending', null);
    this.notify();
    void this.processQueue();
  }

  async processQueue(): Promise<void> {
    if (!this.cloudUploadEnabled) {
      return;
    }
    if (this.isProcessing) {
      this.hasPendingRun = true;
      return;
    }

    this.isProcessing = true;

    try {
      const net = await this.network.getNetworkStatus();
      if (!net.isConnected || net.isInternetReachable === false) {
        return;
      }

      const pendingUploads = await this.uploadRepo.getPendingUploads();
      for (const upload of pendingUploads) {
        await this.uploadRepo.updateStatus(upload.id, 'uploading', null);
        this.notify();

        try {
          const { error } = await this.uploader(
            upload.storage_path,
            upload.local_uri,
          );

          if (error) {
            await this.uploadRepo.updateStatus(
              upload.id,
              'failed',
              error.message,
            );
            this.notify();
            if (this.isNetworkError(error)) {
              break;
            }
          } else {
            // Upload succeeded
            await this.uploadRepo.updateStatus(upload.id, 'synced', null);

            // Update local memory item
            await this.localMemoryRepo.updateItemSyncStatus(
              upload.item_id,
              'synced',
            );

            // Queue metadata sync to Supabase Postgres
            const item = await this.localMemoryRepo.getItemsByMemoryId(
              upload.memory_id,
            );
            const thisItem = item.find((i) => i.id === upload.item_id);

            const itemType =
              thisItem?.item_type ||
              (upload.storage_path.endsWith('.m4a') ? 'voice' : 'photo');

            await this.syncQueueRepo.enqueue({
              entity_type: 'memory_item',
              entity_id: upload.item_id,
              operation: 'insert',
              payload: JSON.stringify({
                id: upload.item_id,
                memory_id: upload.memory_id,
                item_type: itemType,
                storage_path: upload.storage_path,
                text_content: thisItem?.text_content ?? null,
                caption: thisItem?.text_content ?? null,
                size_bytes: upload.size_bytes,
                order_index: 0,
                updated_at: new Date().toISOString(),
              }),
            });

            this.notify();
          }
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          await this.uploadRepo.updateStatus(upload.id, 'failed', errMsg);
          this.notify();
          if (this.isNetworkError(err)) {
            break;
          }
        }
      }
    } finally {
      this.isProcessing = false;
      if (this.hasPendingRun) {
        this.hasPendingRun = false;
        void this.processQueue();
      }
    }
  }

  async getUploadsForMemory(memoryId: string): Promise<LocalMediaUpload[]> {
    return this.uploadRepo.getUploadsByMemoryId(memoryId);
  }

  private isNetworkError(error: any): boolean {
    const msg = (error?.message || '').toLowerCase();
    return (
      msg.includes('network') ||
      msg.includes('fetch') ||
      msg.includes('timeout') ||
      msg.includes('abort') ||
      msg.includes('connection')
    );
  }
}

export const photoUploadQueue = new PhotoUploadQueue();
