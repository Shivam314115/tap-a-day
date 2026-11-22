import {
  PhotoUploadRepository,
  photoUploadRepository,
  LocalMediaUpload,
} from './photoUploadRepository';
import {
  LocalMemoryRepository,
  localMemoryRepository,
} from '@/src/features/memories/localMemoryRepository';
import {
  SyncQueueRepository,
  syncQueueRepository,
} from '@/src/features/sync/syncQueueRepository';
import {
  IImageCompressor,
  imageCompressor,
} from '@/src/platform/imageCompressor';
import { INetworkService, networkService } from '@/src/platform/network';
import { buildMediaStoragePath, uploadMediaFile } from '@/src/lib/storage';
import { canAddPhoto, canAddVoice, PlanType } from '@/src/config/plans';

export interface QueuePhotoInput {
  ownerId: string;
  memoryId: string;
  uri: string;
  caption?: string | null;
  plan?: PlanType;
}

export interface QueuePhotoResult {
  success: boolean;
  itemId?: string;
  uploadId?: string;
  storagePath?: string;
  localUri?: string;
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
}

export class PhotoUploadQueue {
  private uploadRepo: PhotoUploadRepository;
  private localMemoryRepo: LocalMemoryRepository;
  private syncQueueRepo: SyncQueueRepository;
  private compressor: IImageCompressor;
  private network: INetworkService;
  private uploader: MediaUploader;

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
  }

  start(): void {
    if (this.isStarted) return;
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
    const { ownerId, memoryId, uri, caption, plan = 'free' } = input;

    // 1. Quota check against plans.ts
    const usedBytes = await this.uploadRepo.getTotalStorageUsed();
    const initialCheck = canAddPhoto(plan, usedBytes, 180 * 1024);
    if (!initialCheck.allowed) {
      return {
        success: false,
        error: initialCheck.gentleMessage,
      };
    }

    // 2. Compress locally
    const compressed = await this.compressor.compressAsync(uri, {
      maxWidth: 1920,
      quality: 0.75,
    });

    // 3. Exact quota re-check with compressed size
    const exactCheck = canAddPhoto(plan, usedBytes, compressed.sizeBytes);
    if (!exactCheck.allowed) {
      return {
        success: false,
        error: exactCheck.gentleMessage,
      };
    }

    // 4. Generate ids and standardized storage path
    const itemId = `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = buildMediaStoragePath(ownerId, memoryId, itemId, 'jpg');
    const now = new Date().toISOString();

    // 5. Save local memory item (starts pending_insert)
    await this.localMemoryRepo.saveItem({
      id: itemId,
      memory_id: memoryId,
      item_type: 'photo',
      text_content: caption?.trim() || null,
      media_path: compressed.uri,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'pending_insert',
      created_at: now,
      updated_at: now,
    });

    // 6. Record upload queue item (starts pending)
    const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

    // 7. Trigger upload asynchronously
    void this.processQueue();

    return {
      success: true,
      itemId,
      uploadId,
      storagePath,
      localUri: compressed.uri,
    };
  }

  async queueVoiceNote(input: QueueVoiceInput): Promise<QueueVoiceResult> {
    const { ownerId, memoryId, uri, durationSec, caption, plan = 'free' } = input;

    // 1. Quota check against plans.ts (Free: 3 mins)
    const check = canAddVoice(plan, durationSec);
    if (!check.allowed) {
      return {
        success: false,
        error: check.gentleMessage,
      };
    }

    const itemId = `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = buildMediaStoragePath(ownerId, memoryId, itemId, 'm4a');
    const now = new Date().toISOString();
    const sizeBytes = Math.round(durationSec * 16 * 1024);

    // 2. Save local memory item
    await this.localMemoryRepo.saveItem({
      id: itemId,
      memory_id: memoryId,
      item_type: 'voice',
      text_content: caption?.trim() || null,
      media_path: uri,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'pending_insert',
      created_at: now,
      updated_at: now,
    });

    // 3. Save upload record
    const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
    };
  }

  async retryUpload(uploadId: string): Promise<void> {
    const upload = await this.uploadRepo.getUploadById(uploadId);
    if (!upload) return;

    await this.uploadRepo.updateStatus(uploadId, 'pending', null);
    this.notify();
    void this.processQueue();
  }

  async processQueue(): Promise<void> {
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
