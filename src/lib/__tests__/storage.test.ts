import {
  buildMediaStoragePath,
  createMediaSignedUrl,
  uploadMediaFile,
  deleteMediaFile,
  MEDIA_BUCKET,
  SIGNED_URL_EXPIRY_SECONDS,
} from '../storage';
import { supabase } from '../supabase';

describe('Storage Helpers and Signed URL (T2.4 & T5.1)', () => {
  it('buildMediaStoragePath adheres strictly to {owner_id}/{memory_id}/{item_id}.{ext}', () => {
    const path = buildMediaStoragePath('user-1', 'memory-1', 'item-1', 'jpg');
    expect(path).toBe('user-1/memory-1/item-1.jpg');

    const pathWithDot = buildMediaStoragePath('user-1', 'memory-1', 'item-1', '.m4a');
    expect(pathWithDot).toBe('user-1/memory-1/item-1.m4a');
  });

  it('createMediaSignedUrl requests signed URL from private media bucket with 10-min default', async () => {
    const mockCreateSignedUrl = jest.fn().mockResolvedValue({
      data: {
        signedUrl: 'https://mock.supabase.co/storage/v1/object/sign/media/path.jpg?token=mocktoken',
      },
      error: null,
    });

    jest.spyOn(supabase.storage, 'from').mockReturnValue({
      createSignedUrl: mockCreateSignedUrl,
    } as any);

    const result = await createMediaSignedUrl('user-1/memory-1/item-1.jpg');

    expect(supabase.storage.from).toHaveBeenCalledWith(MEDIA_BUCKET);
    expect(mockCreateSignedUrl).toHaveBeenCalledWith(
      'user-1/memory-1/item-1.jpg',
      SIGNED_URL_EXPIRY_SECONDS,
    );
    expect(result.signedUrl).toContain('token=');
    expect(result.error).toBeNull();
  });

  it('uploadMediaFile uploads to private bucket with upsert', async () => {
    const mockUpload = jest.fn().mockResolvedValue({
      data: { path: 'user-1/mem-1/item-1.jpg' },
      error: null,
    });

    jest.spyOn(supabase.storage, 'from').mockReturnValue({
      upload: mockUpload,
    } as any);

    const result = await uploadMediaFile(
      'user-1/mem-1/item-1.jpg',
      'file:///local.jpg',
      'image/jpeg',
    );

    expect(supabase.storage.from).toHaveBeenCalledWith(MEDIA_BUCKET);
    expect(mockUpload).toHaveBeenCalledWith(
      'user-1/mem-1/item-1.jpg',
      expect.anything(),
      { contentType: 'image/jpeg', upsert: true },
    );
    expect(result.error).toBeNull();
  });

  it('deleteMediaFile removes file from private bucket', async () => {
    const mockRemove = jest.fn().mockResolvedValue({
      data: [{ name: 'item-1.jpg' }],
      error: null,
    });

    jest.spyOn(supabase.storage, 'from').mockReturnValue({
      remove: mockRemove,
    } as any);

    const result = await deleteMediaFile('user-1/mem-1/item-1.jpg');

    expect(supabase.storage.from).toHaveBeenCalledWith(MEDIA_BUCKET);
    expect(mockRemove).toHaveBeenCalledWith(['user-1/mem-1/item-1.jpg']);
    expect(result.error).toBeNull();
  });
});
