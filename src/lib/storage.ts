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
