import { localDb } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { PhotoUploadQueue } from '../photoUploadQueue';
import { PhotoUploadRepository } from '../photoUploadRepository';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { SyncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { INetworkService } from '@/src/platform/network';
import { IImageCompressor } from '@/src/platform/imageCompressor';
import { BYTES_PER_GB } from '@/src/config/plans';

describe('PhotoUploadQueue (T5.1 & T5.3)', () => {
  let uploadRepo: PhotoUploadRepository;
  let localMemoryRepo: LocalMemoryRepository;
  let syncQueueRepo: SyncQueueRepository;
  let mockCompressor: IImageCompressor;
  let mockNetwork: INetworkService;
  let mockUploader: jest.Mock;
  let queue: PhotoUploadQueue;

  beforeEach(async () => {
    await localDb.closeAsync();
    await localDb.init();
    await runLocalMigrations(localDb);

    uploadRepo = new PhotoUploadRepository(localDb);
    localMemoryRepo = new LocalMemoryRepository(localDb);
    syncQueueRepo = new SyncQueueRepository(localDb);

    mockCompressor = {
      compressAsync: jest.fn(async (uri) => ({
        uri: `${uri}_compressed.jpg`,
        width: 1920,
        height: 1080,
        sizeBytes: 150000,
      })),
    };

    mockNetwork = {
      getNetworkStatus: jest.fn(async () => ({
        isConnected: true,
        isInternetReachable: true,
      })),
      onNetworkChange: jest.fn(() => () => {}),
    };

    mockUploader = jest.fn(async () => ({ error: null }));

    queue = new PhotoUploadQueue({
      uploadRepo,
      localMemoryRepo,
      syncQueueRepo,
      compressor: mockCompressor,
      network: mockNetwork,
      uploader: mockUploader,
      cloudUploadEnabled: true,
    });
  });

  afterAll(async () => {
    await localDb.closeAsync();
  });

  it('queues a photo: compresses, saves local item, and uploads to storage', async () => {
    const result = await queue.queuePhoto({
      ownerId: 'user-1',
      memoryId: 'mem-100',
      uri: 'file:///original_pic.jpg',
      caption: 'Sunset at the lake',
    });

    expect(result.success).toBe(true);
    expect(result.itemId).toBeDefined();
    expect(result.uploadId).toBeDefined();
    expect(result.storagePath).toContain('user-1/mem-100/');

    // Compression was called
    expect(mockCompressor.compressAsync).toHaveBeenCalledWith(
      'file:///original_pic.jpg',
      expect.any(Object),
    );

    // Wait a tick for async processQueue to finish
    await new Promise((r) => setTimeout(r, 50));

    // Uploader was called
    expect(mockUploader).toHaveBeenCalledWith(
      result.storagePath,
      'file:///original_pic.jpg_compressed.jpg',
    );

    // Local item was saved
    const items = await localMemoryRepo.getItemsByMemoryId('mem-100');
    expect(items.length).toBe(1);
    expect(items[0].text_content).toBe('Sunset at the lake');
    expect(items[0].sync_status).toBe('synced');

    // Upload record is marked synced
    const upload = await uploadRepo.getUploadById(result.uploadId!);
    expect(upload?.status).toBe('synced');

    // Sync queue received memory_item
    const queueItems = await syncQueueRepo.peekQueue(10);
    expect(queueItems.length).toBe(1);
    expect(queueItems[0].entity_type).toBe('memory_item');
  });

  it('handles upload failure gracefully and retains failed status for retry', async () => {
    mockUploader.mockResolvedValueOnce({
      error: new Error('Network timeout uploading file'),
    });

    const result = await queue.queuePhoto({
      ownerId: 'user-1',
      memoryId: 'mem-101',
      uri: 'file:///pic_fail.jpg',
    });

    expect(result.success).toBe(true);

    await new Promise((r) => setTimeout(r, 50));

    const upload = await uploadRepo.getUploadById(result.uploadId!);
    expect(upload?.status).toBe('failed');
    expect(upload?.error).toContain('Network timeout');

    // Retrying with successful uploader
    mockUploader.mockResolvedValueOnce({ error: null });
    await queue.retryUpload(upload!.id);

    await new Promise((r) => setTimeout(r, 50));

    const retried = await uploadRepo.getUploadById(result.uploadId!);
    expect(retried?.status).toBe('synced');
    expect(retried?.error).toBeNull();
  });

  it('enforces 1 GB free photo storage limit (T5.3)', async () => {
    // Fill storage up to limit
    await uploadRepo.insertUpload({
      id: 'up-huge',
      item_id: 'item-huge',
      memory_id: 'mem-huge',
      local_uri: 'file:///huge.jpg',
      storage_path: 'user-1/mem/huge.jpg',
      status: 'synced',
      size_bytes: 1 * BYTES_PER_GB, // Already at 1 GB!
      error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const result = await queue.queuePhoto({
      ownerId: 'user-1',
      memoryId: 'mem-new',
      uri: 'file:///blocked.jpg',
      plan: 'free',
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain(
      "You've reached your 1 GB photo storage limit. Upgrade to Memory Plus to keep capturing photos.",
    );

    // Ensure no new upload was created
    const uploads = await uploadRepo.getUploadsByMemoryId('mem-new');
    expect(uploads.length).toBe(0);
  });

  it('queues a voice note: saves local item with item_type voice and uploads (T6.1)', async () => {
    const result = await queue.queueVoiceNote({
      ownerId: 'user-1',
      memoryId: 'mem-voice',
      uri: 'file:///voice.m4a',
      durationSec: 45,
      caption: 'Evening reflections',
    });

    expect(result.success).toBe(true);
    expect(result.itemId).toBeDefined();
    expect(result.storagePath).toContain('user-1/mem-voice/');
    expect(result.storagePath).toContain('.m4a');

    await new Promise((r) => setTimeout(r, 50));

    // Item was saved
    const items = await localMemoryRepo.getItemsByMemoryId('mem-voice');
    expect(items.length).toBe(1);
    expect(items[0].item_type).toBe('voice');
    expect(items[0].text_content).toBe('Evening reflections');
    expect(items[0].sync_status).toBe('synced');

    // Sync queue received memory_item with voice type
    const queueItems = await syncQueueRepo.peekQueue(10);
    const voiceItem = queueItems.find((q) => q.entity_id === result.itemId);
    expect(voiceItem).toBeDefined();
    const payload = JSON.parse(voiceItem!.payload);
    expect(payload.item_type).toBe('voice');
  });

  it('enforces 3-minute voice limit from plans.ts (T6.1)', async () => {
    const result = await queue.queueVoiceNote({
      ownerId: 'user-1',
      memoryId: 'mem-voice-cap',
      uri: 'file:///too_long.m4a',
      durationSec: 181, // Over 3 minutes!
      plan: 'free',
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('limited to 3 minutes');
  });

  it('stores media locally without cloud uploads when cloudUploadEnabled is false', async () => {
    const localQueue = new PhotoUploadQueue({
      uploadRepo,
      localMemoryRepo,
      syncQueueRepo,
      compressor: mockCompressor,
      network: mockNetwork,
      uploader: mockUploader,
      cloudUploadEnabled: false,
    });

    const photoResult = await localQueue.queuePhoto({
      ownerId: 'local_user',
      memoryId: 'mem-local-1',
      uri: 'file:///mock-cache-directory/camera.jpg',
      origin: 'camera',
    });

    expect(photoResult.success).toBe(true);
    expect(photoResult.mediaSource).toBe('app_folder');
    expect(mockUploader).not.toHaveBeenCalled();
  });
});
