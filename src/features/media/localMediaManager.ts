import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { imageCompressor } from '@/src/platform/imageCompressor';
import { crypto } from '@/src/platform/crypto';
import { localMemoryRepository, MediaSourceType } from '@/src/features/memories/localMemoryRepository';

export type MediaCategory = 'photos' | 'videos' | 'voice' | 'thumbs';

export interface StoredMediaDescriptor {
  uri: string;
  thumbnailPath: string | null;
  sizeBytes: number;
  durationSec: number | null;
  mimeType: string;
  mediaSource: MediaSourceType;
  externalAssetId: string | null;
}

export interface LocalStorageBreakdown {
  appFolderBytes: number;
  photosBytes: number;
  videosBytes: number;
  voiceBytes: number;
  thumbsBytes: number;
  appPhotoCount: number;
  appVideoCount: number;
  appVoiceCount: number;
  galleryLinkedCount: number;
  totalMediaCount: number;
}

export function getAppMediaRoot(): string {
  const base = FileSystem.documentDirectory || FileSystem.cacheDirectory || 'file:///';
  return base.endsWith('/') ? `${base}tapaday_media/` : `${base}/tapaday_media/`;
}

export function getMediaSubdirectory(category: MediaCategory): string {
  return `${getAppMediaRoot()}${category}/`;
}

export async function ensureMediaDirectories(): Promise<void> {
  const categories: MediaCategory[] = ['photos', 'videos', 'voice', 'thumbs'];
  for (const cat of categories) {
    const dir = getMediaSubdirectory(cat);
    try {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    } catch {
      // Directory may already exist
    }
  }
}

async function safeGetFileSize(uri: string, fallback = 0): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && typeof (info as any).size === 'number') {
      return (info as any).size;
    }
  } catch {
    // Ignore file info errors
  }
  return fallback;
}

async function safeDeleteTempCacheFile(uri?: string | null): Promise<void> {
  if (!uri) return;
  const cacheDir = FileSystem.cacheDirectory;
  // Delete only temporary cache files owned by app cache so user gallery files are never touched
  const isCacheFile =
    (cacheDir && uri.startsWith(cacheDir)) ||
    uri.includes('/cache/ImagePicker/') ||
    uri.includes('/cache/ImageManipulator/') ||
    uri.includes('/Cache/');
  if (!isCacheFile) return;

  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Ignore cleanup errors
  }
}

async function moveOrCopyIntoAppFolder(sourceUri: string, destUri: string): Promise<void> {
  try {
    await FileSystem.moveAsync({ from: sourceUri, to: destUri });
  } catch {
    await FileSystem.copyAsync({ from: sourceUri, to: destUri });
    await safeDeleteTempCacheFile(sourceUri);
  }
}

function getExtensionFromUri(uri: string, fallbackExt: string): string {
  const clean = uri.split('?')[0];
  const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  return match ? match[1].toLowerCase() : fallbackExt;
}

async function generateVideoThumbnail(videoUri: string, id: string): Promise<string | null> {
  try {
    await ensureMediaDirectories();
    const { uri: tempThumbUri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
      time: 500,
    });
    const destThumb = `${getMediaSubdirectory('thumbs')}${id}.jpg`;
    await moveOrCopyIntoAppFolder(tempThumbUri, destThumb);
    return destThumb;
  } catch {
    return null;
  }
}

export async function generatePhotoThumbnail(
  photoUri: string,
  id: string,
): Promise<string | null> {
  try {
    await ensureMediaDirectories();
    const resized = await imageCompressor.compressAsync(photoUri, {
      maxWidth: 512,
      quality: 0.72,
      format: 'jpeg',
    });
    const destThumb = `${getMediaSubdirectory('thumbs')}${id}.jpg`;
    await moveOrCopyIntoAppFolder(resized.uri, destThumb);
    return destThumb;
  } catch {
    return null;
  }
}

async function resolveExternalGalleryUri(
  pickedUri: string,
  assetId?: string | null,
): Promise<{ uri: string; externalAssetId: string | null }> {
  if (!assetId) {
    return { uri: pickedUri, externalAssetId: null };
  }

  try {
    const perm = await MediaLibrary.getPermissionsAsync();
    if (!perm.granted) {
      await MediaLibrary.requestPermissionsAsync();
    }
    const info = await MediaLibrary.getAssetInfoAsync(assetId);
    const persistentUri = info?.localUri || info?.uri;
    if (persistentUri) {
      // Remove any temporary duplicate copy created by ImagePicker in cache
      if (persistentUri !== pickedUri) {
        await safeDeleteTempCacheFile(pickedUri);
      }
      return {
        uri: persistentUri,
        externalAssetId: assetId,
      };
    }
  } catch {
    // Fall back to picked URI safely
  }

  return { uri: pickedUri, externalAssetId: assetId };
}

export const localMediaManager = {
  /**
   * Moves an in-app camera capture into `tapaday_media/photos/` and deletes cache temps.
   * Never saves a duplicate copy to the device gallery.
   */
  async saveCapturedPhoto(
    cameraCacheUri: string,
    itemId: string = crypto.generateUUID(),
  ): Promise<StoredMediaDescriptor> {
    await ensureMediaDirectories();
    const compressed = await imageCompressor.compressAsync(cameraCacheUri, {
      maxWidth: 1920,
      quality: 0.78,
      format: 'jpeg',
    });

    const destUri = `${getMediaSubdirectory('photos')}${itemId}.jpg`;
    await moveOrCopyIntoAppFolder(compressed.uri, destUri);
    if (compressed.uri !== cameraCacheUri) {
      await safeDeleteTempCacheFile(cameraCacheUri);
    }

    const sizeBytes = await safeGetFileSize(destUri, compressed.sizeBytes);
    return {
      uri: destUri,
      thumbnailPath: null,
      sizeBytes,
      durationSec: null,
      mimeType: 'image/jpeg',
      mediaSource: 'app_folder',
      externalAssetId: null,
    };
  },

  /**
   * Links a gallery/local-storage photo without copying it into `tapaday_media/` or duplicating in gallery.
   */
  async attachGalleryPhoto(options: {
    uri: string;
    assetId?: string | null;
    fileSize?: number;
    mimeType?: string;
  }): Promise<StoredMediaDescriptor> {
    const resolved = await resolveExternalGalleryUri(options.uri, options.assetId);
    const sizeBytes = options.fileSize ?? (await safeGetFileSize(resolved.uri, 0));
    return {
      uri: resolved.uri,
      thumbnailPath: null,
      sizeBytes,
      durationSec: null,
      mimeType: options.mimeType || 'image/jpeg',
      mediaSource: 'external_gallery',
      externalAssetId: resolved.externalAssetId,
    };
  },

  /**
   * Moves an in-app captured video into `tapaday_media/videos/` and creates a poster thumbnail in `thumbs/`.
   * Never duplicates to device gallery.
   */
  async saveCapturedVideo(
    cameraCacheUri: string,
    durationSec: number | null,
    itemId: string = crypto.generateUUID(),
  ): Promise<StoredMediaDescriptor> {
    await ensureMediaDirectories();
    const ext = getExtensionFromUri(cameraCacheUri, 'mp4');
    const destUri = `${getMediaSubdirectory('videos')}${itemId}.${ext}`;
    await moveOrCopyIntoAppFolder(cameraCacheUri, destUri);

    const thumbnailPath = await generateVideoThumbnail(destUri, itemId);
    const sizeBytes = await safeGetFileSize(destUri, 0);

    return {
      uri: destUri,
      thumbnailPath,
      sizeBytes,
      durationSec,
      mimeType: ext === 'mov' ? 'video/quicktime' : 'video/mp4',
      mediaSource: 'app_folder',
      externalAssetId: null,
    };
  },

  /**
   * Links a gallery/local-storage video without copying the video file into `tapaday_media/`.
   */
  async attachGalleryVideo(options: {
    uri: string;
    assetId?: string | null;
    durationSec?: number | null;
    fileSize?: number;
    mimeType?: string;
    itemId?: string;
  }): Promise<StoredMediaDescriptor> {
    const resolved = await resolveExternalGalleryUri(options.uri, options.assetId);
    const thumbId = options.itemId || crypto.generateUUID();
    const thumbnailPath = await generateVideoThumbnail(resolved.uri, thumbId);
    const sizeBytes = options.fileSize ?? (await safeGetFileSize(resolved.uri, 0));

    return {
      uri: resolved.uri,
      thumbnailPath,
      sizeBytes,
      durationSec: options.durationSec ?? null,
      mimeType: options.mimeType || 'video/mp4',
      mediaSource: 'external_gallery',
      externalAssetId: resolved.externalAssetId,
    };
  },

  /**
   * Moves an in-app voice recording into `tapaday_media/voice/` so OS cache cleanup never deletes it.
   */
  async saveCapturedVoice(
    recorderTempUri: string,
    durationSec: number,
    itemId: string = crypto.generateUUID(),
  ): Promise<StoredMediaDescriptor> {
    await ensureMediaDirectories();
    const ext = getExtensionFromUri(recorderTempUri, 'm4a');
    const destUri = `${getMediaSubdirectory('voice')}${itemId}.${ext}`;

    if (recorderTempUri.startsWith('file://') || recorderTempUri.startsWith('/')) {
      try {
        await moveOrCopyIntoAppFolder(recorderTempUri, destUri);
      } catch {
        // Keep original URI if recording was mock/unreachable in test environment
      }
    }

    const fallbackEstimate = Math.round(Math.max(1, durationSec) * 16 * 1024);
    const actualSize = await safeGetFileSize(destUri, 0);
    const finalUri = actualSize > 0 ? destUri : recorderTempUri;

    return {
      uri: finalUri,
      thumbnailPath: null,
      sizeBytes: actualSize > 0 ? actualSize : fallbackEstimate,
      durationSec,
      mimeType: 'audio/mp4',
      mediaSource: 'app_folder',
      externalAssetId: null,
    };
  },

  /**
   * Deletes app-folder media safely when an item is removed.
   * Never deletes user files that originated from external device gallery.
   */
  async deleteLocalMediaItem(item: {
    media_path?: string | null;
    media_source?: MediaSourceType | null;
    thumbnail_path?: string | null;
  }): Promise<void> {
    const root = getAppMediaRoot();

    if (
      item.media_path &&
      item.media_source !== 'external_gallery' &&
      item.media_path.startsWith(root)
    ) {
      try {
        await FileSystem.deleteAsync(item.media_path, { idempotent: true });
      } catch {
        // Ignore cleanup failure
      }
    }

    if (item.thumbnail_path && item.thumbnail_path.startsWith(root)) {
      try {
        await FileSystem.deleteAsync(item.thumbnail_path, { idempotent: true });
      } catch {
        // Ignore cleanup failure
      }
    }
  },

  /**
   * Wipes entire app media folder (`tapaday_media/`) on full local data wipe.
   */
  async wipeAppMediaFolder(): Promise<void> {
    try {
      await FileSystem.deleteAsync(getAppMediaRoot(), { idempotent: true });
    } catch {
      // Ignore cleanup failure
    }
  },

  /**
   * Computes local media breakdown across app folder & external gallery links.
   */
  async getLocalStorageBreakdown(): Promise<LocalStorageBreakdown> {
    const items = await localMemoryRepository.getAllItems();

    let photosBytes = 0;
    let videosBytes = 0;
    let voiceBytes = 0;
    const thumbsBytes = 0;
    let appPhotoCount = 0;
    let appVideoCount = 0;
    let appVoiceCount = 0;
    let galleryLinkedCount = 0;

    for (const item of items) {
      const size = Number(item.size_bytes) || 0;
      const isExternal = item.media_source === 'external_gallery';

      if (item.item_type === 'photo') {
        if (isExternal) {
          galleryLinkedCount++;
        } else {
          appPhotoCount++;
          photosBytes += size;
        }
      } else if (item.item_type === 'video') {
        if (isExternal) {
          galleryLinkedCount++;
        } else {
          appVideoCount++;
          videosBytes += size;
        }
      } else if (item.item_type === 'voice') {
        appVoiceCount++;
        voiceBytes += size;
      }
    }

    const appFolderBytes = photosBytes + videosBytes + voiceBytes + thumbsBytes;
    const totalMediaCount = appPhotoCount + appVideoCount + appVoiceCount + galleryLinkedCount;

    return {
      appFolderBytes,
      photosBytes,
      videosBytes,
      voiceBytes,
      thumbsBytes,
      appPhotoCount,
      appVideoCount,
      appVoiceCount,
      galleryLinkedCount,
      totalMediaCount,
    };
  },
};
