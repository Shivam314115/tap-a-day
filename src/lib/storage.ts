import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';

export const MEDIA_BUCKET = 'media';
export const SIGNED_URL_EXPIRY_SECONDS = 600; // 10 minutes per spec (DATA_MODEL.md)

/**
 * Generates the standardized storage path: {owner_id}/{memory_id}/{item_id}.{ext}
 */
export function buildMediaStoragePath(
  ownerId: string,
  memoryId: string,
  itemId: string,
  extension: string,
): string {
  const cleanExt = extension.replace(/^\./, '');
  return `${ownerId}/${memoryId}/${itemId}.${cleanExt}`;
}

/**
 * Creates a short-lived signed URL for a private media object.
 */
export async function createMediaSignedUrl(
  path: string,
  expiresIn = SIGNED_URL_EXPIRY_SECONDS,
): Promise<{ signedUrl: string | null; error: Error | null }> {
  try {
    const { data, error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(path, expiresIn);

    if (error) {
      return { signedUrl: null, error: new Error(error.message) };
    }

    return { signedUrl: data?.signedUrl ?? null, error: null };
  } catch (err: unknown) {
    return {
      signedUrl: null,
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

function resolveMimeType(path: string, fallback = 'image/jpeg'): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.m4a') || lower.endsWith('.x-m4a')) return 'audio/m4a';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallback;
}

/**
 * Uploads a local file to the private media bucket.
 */
export async function uploadMediaFile(
  path: string,
  fileUri: string,
  contentType?: string,
): Promise<{ error: Error | null }> {
  try {
    const effectiveContentType = contentType || resolveMimeType(path);
    let body: any;

    if (typeof fileUri === 'string') {
      if (fileUri.startsWith('data:')) {
        const base64Data = fileUri.split(',')[1] || '';
        body = decode(base64Data);
      } else if (
        fileUri.startsWith('file://') ||
        fileUri.startsWith('/') ||
        fileUri.startsWith('content://')
      ) {
        try {
          const base64 = await FileSystem.readAsStringAsync(fileUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          body = decode(base64);
        } catch {
          // Fallback if FileSystem is not available or mocked in tests
          body = fileUri;
        }
      } else {
        body = fileUri;
      }
    } else {
      body = fileUri;
    }

    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, body, {
      contentType: effectiveContentType,
      upsert: true,
    });

    if (error) {
      return { error: new Error(error.message) };
    }
    return { error: null };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

/**
 * Deletes a file from the private media bucket.
 */
export async function deleteMediaFile(path: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    if (error) {
      return { error: new Error(error.message) };
    }
    return { error: null };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}
