import { localDb } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  photoUploadRepository,
  LocalMediaUpload,
} from '../photoUploadRepository';

describe('PhotoUploadRepository (T5.1)', () => {
  beforeEach(async () => {
    await localDb.closeAsync();
    await localDb.init();
    await runLocalMigrations(localDb);
  });

  afterAll(async () => {
    await localDb.closeAsync();
  });

  it('inserts and retrieves an upload by id and item_id', async () => {
    const upload: LocalMediaUpload = {
      id: 'up-1',
      item_id: 'item-1',
      memory_id: 'mem-1',
      local_uri: 'file:///photo.jpg',
      storage_path: 'user-1/mem-1/item-1.jpg',
      status: 'pending',
      size_bytes: 200000,
      error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await photoUploadRepository.insertUpload(upload);

    const retrievedById = await photoUploadRepository.getUploadById('up-1');
    expect(retrievedById).not.toBeNull();
    expect(retrievedById?.item_id).toBe('item-1');
    expect(retrievedById?.status).toBe('pending');

    const retrievedByItem = await photoUploadRepository.getUploadByItemId('item-1');
    expect(retrievedByItem?.id).toBe('up-1');
  });

  it('updates upload status and error message', async () => {
    const upload: LocalMediaUpload = {
      id: 'up-2',
      item_id: 'item-2',
      memory_id: 'mem-2',
      local_uri: 'file:///photo2.jpg',
      storage_path: 'user-1/mem-2/item-2.jpg',
      status: 'pending',
      size_bytes: 150000,
      error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await photoUploadRepository.insertUpload(upload);
    await photoUploadRepository.updateStatus('up-2', 'failed', 'Network timeout');

    const updated = await photoUploadRepository.getUploadById('up-2');
    expect(updated?.status).toBe('failed');
    expect(updated?.error).toBe('Network timeout');
  });

  it('calculates total storage used across uploads', async () => {
    await photoUploadRepository.insertUpload({
      id: 'up-10',
      item_id: 'item-10',
      memory_id: 'mem-10',
      local_uri: 'file:///1.jpg',
      storage_path: 'u/m/1.jpg',
      status: 'synced',
      size_bytes: 1000,
      error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await photoUploadRepository.insertUpload({
      id: 'up-11',
      item_id: 'item-11',
      memory_id: 'mem-10',
      local_uri: 'file:///2.jpg',
      storage_path: 'u/m/2.jpg',
      status: 'pending',
      size_bytes: 2500,
      error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const total = await photoUploadRepository.getTotalStorageUsed();
    expect(total).toBe(3500);
  });
});
