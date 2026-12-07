export function isLocalMediaUri(uri?: string | null): boolean {
  if (!uri) return false;
  return (
    uri.startsWith('file://') ||
    uri.startsWith('content://') ||
    uri.startsWith('ph://') ||
    uri.startsWith('assets-library://') ||
    uri.startsWith('data:') ||
    uri.startsWith('/')
  );
}

export function isRemoteHttpUrl(uri?: string | null): boolean {
  if (!uri) return false;
  return uri.startsWith('http://') || uri.startsWith('https://');
}

export function resolveMediaDisplayUri(options: {
  mediaPath?: string | null;
  localUploadUri?: string | null;
  signedUrl?: string | null;
}): string | null {
  const { mediaPath, localUploadUri, signedUrl } = options;

  if (localUploadUri && (isLocalMediaUri(localUploadUri) || isRemoteHttpUrl(localUploadUri))) {
    return localUploadUri;
  }

  if (mediaPath && (isLocalMediaUri(mediaPath) || isRemoteHttpUrl(mediaPath))) {
    return mediaPath;
  }

  if (signedUrl) {
    return signedUrl;
  }

  return null;
}
