import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { getAppMediaRoot, localMediaManager } from '../localMediaManager';

describe('localMediaManager (App Folder & Zero-Duplication Policy)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('moves captured photos into tapaday_media/photos/ without saving to device gallery', async () => {
    const cacheUri = `${FileSystem.cacheDirectory}ImagePicker/camera_123.jpg`;
    const result = await localMediaManager.saveCapturedPhoto(cacheUri, 'photo-uuid-1');

    expect(result.mediaSource).toBe('app_folder');
    expect(result.uri).toBe(`${getAppMediaRoot()}photos/photo-uuid-1.jpg`);
    expect(MediaLibrary.saveToLibraryAsync).not.toHaveBeenCalled();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(cacheUri, { idempotent: true });
  });

  it('links gallery photos without copying to tapaday_media/ and deletes ImagePicker cache copy', async () => {
    const pickerCacheCopy = `${FileSystem.cacheDirectory}ImagePicker/temp_copy.jpg`;
    jest.spyOn(MediaLibrary, 'getAssetInfoAsync').mockResolvedValueOnce({
      id: 'asset-42',
      uri: 'file:///storage/emulated/0/DCIM/Camera/IMG_42.jpg',
      localUri: 'file:///storage/emulated/0/DCIM/Camera/IMG_42.jpg',
      mediaType: 'photo',
      width: 1920,
      height: 1080,
      duration: 0,
    } as any);

    const result = await localMediaManager.attachGalleryPhoto({
      uri: pickerCacheCopy,
      assetId: 'asset-42',
      fileSize: 540000,
      mimeType: 'image/jpeg',
    });

    expect(result.mediaSource).toBe('external_gallery');
    expect(result.uri).toBe('file:///storage/emulated/0/DCIM/Camera/IMG_42.jpg');
    expect(result.externalAssetId).toBe('asset-42');
    expect(FileSystem.moveAsync).not.toHaveBeenCalled();
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(pickerCacheCopy, { idempotent: true });
  });

  it('saves captured video to tapaday_media/videos/ with poster thumbnail', async () => {
    const cacheUri = `${FileSystem.cacheDirectory}camera_clip.mp4`;
    const result = await localMediaManager.saveCapturedVideo(cacheUri, 18, 'vid-uuid-1');

    expect(result.mediaSource).toBe('app_folder');
    expect(result.uri).toBe(`${getAppMediaRoot()}videos/vid-uuid-1.mp4`);
    expect(result.thumbnailPath).toBe(`${getAppMediaRoot()}thumbs/vid-uuid-1.jpg`);
    expect(result.durationSec).toBe(18);
    expect(MediaLibrary.saveToLibraryAsync).not.toHaveBeenCalled();
  });

  it('deletes app_folder files on item delete but never deletes external gallery files', async () => {
    await localMediaManager.deleteLocalMediaItem({
      media_path: `${getAppMediaRoot()}photos/owned.jpg`,
      media_source: 'app_folder',
      thumbnail_path: null,
    });
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
      `${getAppMediaRoot()}photos/owned.jpg`,
      { idempotent: true },
    );

    jest.clearAllMocks();

    await localMediaManager.deleteLocalMediaItem({
      media_path: 'file:///storage/emulated/0/DCIM/Camera/IMG_42.jpg',
      media_source: 'external_gallery',
      thumbnail_path: `${getAppMediaRoot()}thumbs/vid-42.jpg`,
    });

    // External video untouched; app-generated poster thumb cleaned up
    expect(FileSystem.deleteAsync).not.toHaveBeenCalledWith(
      'file:///storage/emulated/0/DCIM/Camera/IMG_42.jpg',
      expect.anything(),
    );
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
      `${getAppMediaRoot()}thumbs/vid-42.jpg`,
      { idempotent: true },
    );
  });
});
