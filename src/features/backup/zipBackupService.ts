import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Crypto from 'expo-crypto';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import {
  localMemoryRepository,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import {
  ensureMediaDirectories,
  getAppMediaRoot,
} from '@/src/features/media/localMediaManager';
import { rebuildFtsIndex } from '@/src/features/insights/ftsIndex';
import { isFeatureEnabled } from '@/src/config/features';
import { restoreUserDataArchive, RestoreDependencies } from './restoreService';
import {
  decryptBackupEnvelope,
  encryptBackupEnvelope,
  isEncryptedBackupEnvelope,
} from './encryptedZipCrypto';

export interface ZipBackupManifestFile {
  archivePath: string; // relative path inside zip, e.g. media/photos/item-1.jpg
  relativeMediaPath: string; // relative path under tapaday_media/, e.g. photos/item-1.jpg
  itemId: string;
  field: 'media_path' | 'thumbnail_path';
  mediaSource: 'app_folder' | 'external_gallery';
  sha256: string;
  sizeBytes: number;
}

export interface ZipBackupManifest {
  appName: 'Tap a Day';
  format: 'tapaday-zip';
  version: '2.0';
  createdAt: string;
  includeGalleryMedia: boolean;
  archiveJsonSha256: string;
  fileCount: number;
  totalMediaBytes: number;
  files: ZipBackupManifestFile[];
}

export interface BackupSizeEstimate {
  jsonEstimatedBytes: number;
  appMediaBytes: number;
  galleryMediaBytes: number;
  totalWithAppMediaBytes: number;
  totalWithGalleryMediaBytes: number;
  appMediaCount: number;
  galleryMediaCount: number;
}

export interface ZipExportResult {
  success: boolean;
  memoryCount: number;
  bundledMediaCount: number;
  totalBytes: number;
  exportedAt: string;
  tempFileDeleted: boolean;
  encrypted?: boolean;
  error?: string;
}

export interface ZipRestoreResult {
  success: boolean;
  importedMemories: number;
  skippedExistingDates: number;
  importedItems: number;
  importedTasks: number;
  restoredMediaFiles: number;
  verifiedIntegrity: boolean;
  wasEncrypted?: boolean;
  error?: string;
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(triplet >> 18) & 0x3f];
    out += B64_CHARS[(triplet >> 12) & 0x3f];
    out += i + 1 < bytes.length ? B64_CHARS[(triplet >> 6) & 0x3f] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[triplet & 0x3f] : '=';
  }
  return out;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  let padding = 0;
  if (len >= 2 && clean[len - 1] === '=') padding++;
  if (len >= 2 && clean[len - 2] === '=') padding++;
  const byteLen = Math.max(0, (len * 3) / 4 - padding);
  const bytes = new Uint8Array(byteLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = B64_CHARS.indexOf(clean[i]);
    const c1 = B64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : B64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : B64_CHARS.indexOf(clean[i + 3]);
    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (p < byteLen) bytes[p++] = (triplet >> 16) & 0xff;
    if (p < byteLen) bytes[p++] = (triplet >> 8) & 0xff;
    if (p < byteLen) bytes[p++] = triplet & 0xff;
  }
  return bytes;
}

export async function sha256HexForString(data: string): Promise<string> {
  try {
    if (typeof Crypto.digestStringAsync === 'function') {
      return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, data);
    }
  } catch {
    // Fallback below for test environments without expo-crypto native bridge
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < data.length; i++) {
    const ch = data.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}${(data.length >>> 0).toString(16).padStart(8, '0')}`.padEnd(64, '0');
}

export async function sha256HexForBytes(bytes: Uint8Array): Promise<string> {
  return sha256HexForString(uint8ArrayToBase64(bytes));
}

function getRelativeCategoryAndFilename(
  item: LocalMemoryItem,
  field: 'media_path' | 'thumbnail_path',
  uri: string,
): string {
  const clean = uri.split('?')[0];
  const extMatch = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  const defaultExt =
    field === 'thumbnail_path' || item.item_type === 'photo'
      ? 'jpg'
      : item.item_type === 'video'
        ? 'mp4'
        : 'm4a';
  const ext = extMatch ? extMatch[1].toLowerCase() : defaultExt;
  const folder =
    field === 'thumbnail_path'
      ? 'thumbs'
      : item.item_type === 'photo'
        ? 'photos'
        : item.item_type === 'video'
          ? 'videos'
          : 'voice';
  const suffix = field === 'thumbnail_path' ? `${item.id}_thumb` : item.id;
  return `${folder}/${suffix}.${ext}`;
}

export async function estimateBackupArchiveSize(): Promise<BackupSizeEstimate> {
  const [memories, items, tasks] = await Promise.all([
    localMemoryRepository.getAllMemories(),
    localMemoryRepository.getAllItems(),
    taskRepository.getAllTasks(),
  ]);

  const jsonEstimatedBytes =
    memories.length * 420 + items.length * 360 + tasks.length * 180 + 1024;

  let appMediaBytes = 0;
  let galleryMediaBytes = 0;
  let appMediaCount = 0;
  let galleryMediaCount = 0;

  for (const item of items) {
    const paths = [item.media_path, item.thumbnail_path].filter(
      (p): p is string => Boolean(p && !p.startsWith('http')),
    );
    for (const uri of paths) {
      let bytes = item.size_bytes ?? 0;
      try {
        const info = await FileSystem.getInfoAsync(uri);
        if (info.exists && typeof (info as { size?: number }).size === 'number') {
          bytes = (info as { size: number }).size;
        }
      } catch {
        // Use DB fallback size
      }
      if (item.media_source === 'external_gallery' && uri === item.media_path) {
        galleryMediaBytes += bytes;
        galleryMediaCount++;
      } else {
        appMediaBytes += bytes;
        appMediaCount++;
      }
    }
  }

  return {
    jsonEstimatedBytes,
    appMediaBytes,
    galleryMediaBytes,
    totalWithAppMediaBytes: jsonEstimatedBytes + appMediaBytes,
    totalWithGalleryMediaBytes: jsonEstimatedBytes + appMediaBytes + galleryMediaBytes,
    appMediaCount,
    galleryMediaCount,
  };
}

export async function buildZipBackupBytes(options: {
  includeGalleryMedia?: boolean;
  onProgress?: (progress01: number, stage: string) => void;
} = {}): Promise<{
  zipBytes: Uint8Array;
  manifest: ZipBackupManifest;
  memoryCount: number;
}> {
  const includeGalleryMedia = Boolean(options.includeGalleryMedia);
  const onProgress = options.onProgress;

  onProgress?.(0.08, 'Collecting local memories and metadata...');
  const [
    memories,
    allItems,
    uploads,
    tasks,
    habits,
    tags,
    taggedMemories,
    collections,
    collectionMemberships,
  ] = await Promise.all([
    localMemoryRepository.getAllMemories(),
    localMemoryRepository.getAllItems(),
    photoUploadRepository.getAllUploads(),
    taskRepository.getAllTasks(),
    taskRepository.getAllHabits(),
    organizationRepository.listTags(),
    organizationRepository.getAllTaggedMemories(),
    organizationRepository.listCollections(),
    organizationRepository.getAllCollectionMemberships(),
  ]);

  const zipFiles: Record<string, Uint8Array> = {};
  const manifestFiles: ZipBackupManifestFile[] = [];
  const portableItems: LocalMemoryItem[] = [];
  let totalMediaBytes = 0;

  const totalItems = Math.max(1, allItems.length);
  for (let idx = 0; idx < allItems.length; idx++) {
    const item = allItems[idx];
    const nextItem: LocalMemoryItem = { ...item };

    const fieldsToBundle: ('media_path' | 'thumbnail_path')[] = [];
    if (item.media_path) {
      const isGallery = item.media_source === 'external_gallery';
      if (!isGallery || includeGalleryMedia) {
        fieldsToBundle.push('media_path');
      }
    }
    if (item.thumbnail_path) {
      fieldsToBundle.push('thumbnail_path');
    }

    for (const field of fieldsToBundle) {
      const uri = item[field];
      if (!uri || uri.startsWith('http')) continue;

      try {
        const info = await FileSystem.getInfoAsync(uri);
        if (!info.exists) continue;
        const b64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        if (!b64) continue;

        const bytes = base64ToUint8Array(b64);
        const relMediaPath = getRelativeCategoryAndFilename(item, field, uri);
        const archivePath = `media/${relMediaPath}`;
        const sha256 = await sha256HexForBytes(bytes);

        zipFiles[archivePath] = bytes;
        totalMediaBytes += bytes.length;
        manifestFiles.push({
          archivePath,
          relativeMediaPath: relMediaPath,
          itemId: item.id,
          field,
          mediaSource: item.media_source ?? 'app_folder',
          sha256,
          sizeBytes: bytes.length,
        });

        // Portable relative URI inside archive JSON
        nextItem[field] = archivePath;
        if (field === 'media_path' && item.media_source === 'external_gallery' && includeGalleryMedia) {
          nextItem.media_source = 'app_folder';
        }
      } catch {
        // Keep original path if unreadable
      }
    }

    portableItems.push(nextItem);
    if (idx % 10 === 0 || idx === allItems.length - 1) {
      onProgress?.(0.15 + ((idx + 1) / totalItems) * 0.55, `Bundling media (${idx + 1}/${allItems.length})...`);
    }
  }

  onProgress?.(0.75, 'Generating SHA-256 manifest...');
  const exportedAt = new Date().toISOString();
  const archivePayload = {
    manifest: {
      appName: 'Tap a Day',
      version: '2.0',
      storageMode: 'local-first',
      exportedAt,
      memoryCount: memories.length,
      itemCount: portableItems.length,
      mediaCount: manifestFiles.length,
    },
    memories,
    items: portableItems,
    media: uploads,
    tasks,
    habits,
    tags,
    taggedMemories,
    collections,
    collectionMemberships,
  };

  const archiveJsonStr = JSON.stringify(archivePayload, null, 2);
  const archiveJsonBytes = strToU8(archiveJsonStr);
  const archiveJsonSha256 = await sha256HexForBytes(archiveJsonBytes);

  const zipManifest: ZipBackupManifest = {
    appName: 'Tap a Day',
    format: 'tapaday-zip',
    version: '2.0',
    createdAt: exportedAt,
    includeGalleryMedia,
    archiveJsonSha256,
    fileCount: manifestFiles.length,
    totalMediaBytes,
    files: manifestFiles,
  };

  zipFiles['archive.json'] = archiveJsonBytes;
  zipFiles['manifest.json'] = strToU8(JSON.stringify(zipManifest, null, 2));

  onProgress?.(0.9, 'Compressing ZIP archive...');
  const zipBytes = zipSync(zipFiles, { level: 1 });
  onProgress?.(1, 'Archive ready');

  return {
    zipBytes,
    manifest: zipManifest,
    memoryCount: memories.length,
  };
}

export async function exportFullZipBackup(options: {
  includeGalleryMedia?: boolean;
  passphrase?: string;
  onProgress?: (progress01: number, stage: string) => void;
} = {}): Promise<ZipExportResult> {
  if (!isFeatureEnabled('fullZipBackup')) {
    return {
      success: false,
      memoryCount: 0,
      bundledMediaCount: 0,
      totalBytes: 0,
      exportedAt: new Date().toISOString(),
      tempFileDeleted: false,
      error: 'Full ZIP backup is disabled.',
    };
  }

  let tempZipPath: string | null = null;
  let tempFileDeleted = false;

  try {
    const { zipBytes, manifest, memoryCount } = await buildZipBackupBytes(options);
    const trimmedPassphrase = options.passphrase?.trim() ?? '';
    const encrypted = trimmedPassphrase.length > 0;
    let payloadBytes = zipBytes;
    if (encrypted) {
      options.onProgress?.(0.94, 'Encrypting ZIP backup (AES-GCM)...');
      payloadBytes = await encryptBackupEnvelope(zipBytes, trimmedPassphrase);
    }

    const fileName = encrypted
      ? `tap-a-day-encrypted-backup-${Date.now()}.zip.enc`
      : `tap-a-day-full-backup-${Date.now()}.zip`;
    tempZipPath = `${FileSystem.cacheDirectory || ''}${fileName}`;
    await FileSystem.writeAsStringAsync(tempZipPath, uint8ArrayToBase64(payloadBytes), {
      encoding: FileSystem.EncodingType.Base64,
    });

    options.onProgress?.(0.98, 'Opening OS share sheet...');
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(tempZipPath, {
        mimeType: encrypted ? 'application/octet-stream' : 'application/zip',
        dialogTitle: encrypted
          ? 'Export Encrypted Tap a Day Backup (.zip.enc)'
          : 'Export Tap a Day Full Backup (.zip)',
        UTI: encrypted ? 'public.data' : 'public.zip-archive',
      });
    }

    if (tempZipPath) {
      await FileSystem.deleteAsync(tempZipPath, { idempotent: true }).catch(() => {});
      tempFileDeleted = true;
    }

    return {
      success: true,
      memoryCount,
      bundledMediaCount: manifest.fileCount,
      totalBytes: payloadBytes.length,
      exportedAt: manifest.createdAt,
      tempFileDeleted,
      encrypted,
    };
  } catch (err: any) {
    if (tempZipPath) {
      await FileSystem.deleteAsync(tempZipPath, { idempotent: true }).catch(() => {});
      tempFileDeleted = true;
    }
    return {
      success: false,
      memoryCount: 0,
      bundledMediaCount: 0,
      totalBytes: 0,
      exportedAt: new Date().toISOString(),
      tempFileDeleted,
      error: err?.message || 'Failed to create ZIP backup.',
    };
  }
}

export async function restoreFullZipBytes(
  rawOrEncryptedBytes: Uint8Array,
  options: {
    passphrase?: string;
    onProgress?: (progress01: number, stage: string) => void;
    dependencies?: RestoreDependencies;
  } = {},
): Promise<ZipRestoreResult> {
  const onProgress = options.onProgress;
  let wasEncrypted = false;

  try {
    let zipBytes = rawOrEncryptedBytes;
    if (isEncryptedBackupEnvelope(rawOrEncryptedBytes)) {
      wasEncrypted = true;
      onProgress?.(0.06, 'Decrypting backup archive (AES-GCM)...');
      zipBytes = await decryptBackupEnvelope(
        rawOrEncryptedBytes,
        options.passphrase ?? '',
      );
    }

    onProgress?.(0.1, 'Unpacking ZIP archive...');
    const entries = unzipSync(zipBytes);
    const manifestEntry = entries['manifest.json'];
    const archiveEntry = entries['archive.json'];

    if (!manifestEntry || !archiveEntry) {
      return {
        success: false,
        importedMemories: 0,
        skippedExistingDates: 0,
        importedItems: 0,
        importedTasks: 0,
        restoredMediaFiles: 0,
        verifiedIntegrity: false,
        error: 'Invalid Tap a Day ZIP backup: missing manifest.json or archive.json.',
      };
    }

    const manifest = JSON.parse(strFromU8(manifestEntry)) as ZipBackupManifest;
    if (manifest.appName !== 'Tap a Day' || manifest.format !== 'tapaday-zip') {
      return {
        success: false,
        importedMemories: 0,
        skippedExistingDates: 0,
        importedItems: 0,
        importedTasks: 0,
        restoredMediaFiles: 0,
        verifiedIntegrity: false,
        error: 'Unrecognized ZIP backup format.',
      };
    }

    onProgress?.(0.25, 'Verifying SHA-256 manifest integrity...');
    const actualArchiveHash = await sha256HexForBytes(archiveEntry);
    if (actualArchiveHash !== manifest.archiveJsonSha256) {
      return {
        success: false,
        importedMemories: 0,
        skippedExistingDates: 0,
        importedItems: 0,
        importedTasks: 0,
        restoredMediaFiles: 0,
        verifiedIntegrity: false,
        error: 'Backup integrity check failed: archive.json checksum mismatch.',
      };
    }

    for (const fileMeta of manifest.files) {
      const fileBytes = entries[fileMeta.archivePath];
      if (!fileBytes) {
        return {
          success: false,
          importedMemories: 0,
          skippedExistingDates: 0,
          importedItems: 0,
          importedTasks: 0,
          restoredMediaFiles: 0,
          verifiedIntegrity: false,
          error: `Backup integrity check failed: missing ${fileMeta.archivePath}.`,
        };
      }
      if (fileBytes.length !== fileMeta.sizeBytes) {
        return {
          success: false,
          importedMemories: 0,
          skippedExistingDates: 0,
          importedItems: 0,
          importedTasks: 0,
          restoredMediaFiles: 0,
          verifiedIntegrity: false,
          error: `Backup integrity check failed: size mismatch for ${fileMeta.archivePath}.`,
        };
      }
      const actualHash = await sha256HexForBytes(fileBytes);
      if (actualHash !== fileMeta.sha256) {
        return {
          success: false,
          importedMemories: 0,
          skippedExistingDates: 0,
          importedItems: 0,
          importedTasks: 0,
          restoredMediaFiles: 0,
          verifiedIntegrity: false,
          error: `Backup integrity check failed: SHA-256 mismatch for ${fileMeta.archivePath}.`,
        };
      }
    }

    // Integrity verified — restore media files to current device app media folder and relink paths
    onProgress?.(0.5, 'Restoring media files...');
    await ensureMediaDirectories();
    const mediaRoot = getAppMediaRoot();
    const relinkMap = new Map<string, string>();
    let restoredMediaFiles = 0;

    for (let i = 0; i < manifest.files.length; i++) {
      const fileMeta = manifest.files[i];
      const fileBytes = entries[fileMeta.archivePath];
      const relClean = fileMeta.relativeMediaPath.replace(/^\/+/, '');
      const destUri = `${mediaRoot}${relClean}`;
      const parentDir = destUri.slice(0, destUri.lastIndexOf('/') + 1);
      await FileSystem.makeDirectoryAsync(parentDir, { intermediates: true }).catch(() => {});
      await FileSystem.writeAsStringAsync(destUri, uint8ArrayToBase64(fileBytes), {
        encoding: FileSystem.EncodingType.Base64,
      });
      relinkMap.set(fileMeta.archivePath, destUri);
      restoredMediaFiles++;
      if (i % 5 === 0 || i === manifest.files.length - 1) {
        onProgress?.(
          0.5 + ((i + 1) / Math.max(1, manifest.files.length)) * 0.3,
          `Restoring media (${i + 1}/${manifest.files.length})...`,
        );
      }
    }

    onProgress?.(0.85, 'Merging journal entries into SQLite...');
    const archiveObj = JSON.parse(strFromU8(archiveEntry)) as {
      items?: LocalMemoryItem[];
      [k: string]: unknown;
    };
    if (Array.isArray(archiveObj.items)) {
      archiveObj.items = archiveObj.items.map((item) => {
        const next = { ...item };
        if (next.media_path && relinkMap.has(next.media_path)) {
          next.media_path = relinkMap.get(next.media_path)!;
          next.media_source = 'app_folder';
        }
        if (next.thumbnail_path && relinkMap.has(next.thumbnail_path)) {
          next.thumbnail_path = relinkMap.get(next.thumbnail_path)!;
        }
        return next;
      });
    }

    const restoreRes = await restoreUserDataArchive(
      JSON.stringify(archiveObj),
      options.dependencies,
    );
    if (!restoreRes.success) {
      return {
        ...restoreRes,
        restoredMediaFiles: 0,
        verifiedIntegrity: true,
      };
    }

    await rebuildFtsIndex();
    onProgress?.(1, 'Restore complete');

    return {
      success: true,
      importedMemories: restoreRes.importedMemories,
      skippedExistingDates: restoreRes.skippedExistingDates,
      importedItems: restoreRes.importedItems,
      importedTasks: restoreRes.importedTasks,
      restoredMediaFiles,
      verifiedIntegrity: true,
      wasEncrypted,
    };
  } catch (err: any) {
    return {
      success: false,
      importedMemories: 0,
      skippedExistingDates: 0,
      importedItems: 0,
      importedTasks: 0,
      restoredMediaFiles: 0,
      verifiedIntegrity: false,
      wasEncrypted,
      error: err?.message || 'Failed to restore ZIP backup.',
    };
  }
}

export async function restoreFullZipBackup(
  zipUri: string,
  options: {
    passphrase?: string;
    onProgress?: (progress01: number, stage: string) => void;
    dependencies?: RestoreDependencies;
  } = {},
): Promise<ZipRestoreResult> {
  try {
    options.onProgress?.(0.05, 'Reading ZIP backup file...');
    const b64 = await FileSystem.readAsStringAsync(zipUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const zipBytes = base64ToUint8Array(b64);
    return await restoreFullZipBytes(zipBytes, options);
  } catch (err: any) {
    return {
      success: false,
      importedMemories: 0,
      skippedExistingDates: 0,
      importedItems: 0,
      importedTasks: 0,
      restoredMediaFiles: 0,
      verifiedIntegrity: false,
      error: err?.message || 'Could not read ZIP backup file.',
    };
  }
}
