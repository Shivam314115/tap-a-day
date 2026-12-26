import * as FileSystem from 'expo-file-system/legacy';
import { strToU8 } from 'fflate';
import { secureStore } from '@/src/platform/secureStore';
import {
  base64ToUint8Array,
  uint8ArrayToBase64,
} from '@/src/features/backup/zipBackupService';
import {
  decryptBytesWithAes256Key,
  encryptBytesWithAes256Key,
  generateRandomAes256KeyBytes,
} from '@/src/features/backup/encryptedZipCrypto';

const TRIP_KEY_PREFIX = 'tapaday_trip_key_';
const TRIP_AAD = strToU8('tapaday-trip-e2ee-v1');

export interface EncryptedTripMedia {
  ciphertext: Uint8Array;
  ciphertextB64: string;
  ivB64: string;
  authTagB64: string;
  sizeBytes: number;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return uint8ArrayToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) {
    throw new Error('Missing encryption key.');
  }
  const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
  return base64ToUint8Array(`${clean}${pad}`);
}

export function getTripGroupKeyRef(groupId: string): string {
  const safeId = groupId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${TRIP_KEY_PREFIX}${safeId}`;
}

export async function generateTripGroupKey(): Promise<string> {
  const bytes = await generateRandomAes256KeyBytes();
  return bytesToBase64Url(bytes);
}

export async function storeTripGroupKey(groupId: string, base64UrlKey: string): Promise<string> {
  const decoded = base64UrlToBytes(base64UrlKey);
  if (decoded.length !== 32) {
    throw new Error('Invalid trip key length (expected 256 bits).');
  }
  const ref = getTripGroupKeyRef(groupId);
  await secureStore.setItem(ref, base64UrlKey.trim());
  return ref;
}

export async function loadTripGroupKey(groupId: string): Promise<string | null> {
  return await secureStore.getItem(getTripGroupKeyRef(groupId));
}

export async function deleteTripGroupKey(groupId: string): Promise<void> {
  await secureStore.deleteItem(getTripGroupKeyRef(groupId));
}

export async function encryptMediaBytes(
  plainBytes: Uint8Array,
  base64UrlKey: string,
  options: { iv?: Uint8Array; forcePureFallback?: boolean } = {},
): Promise<EncryptedTripMedia> {
  const keyBytes = base64UrlToBytes(base64UrlKey);
  const { ciphertext, iv, authTag } = await encryptBytesWithAes256Key(plainBytes, keyBytes, {
    iv: options.iv,
    aad: TRIP_AAD,
    forcePureFallback: options.forcePureFallback,
  });
  return {
    ciphertext,
    ciphertextB64: uint8ArrayToBase64(ciphertext),
    ivB64: uint8ArrayToBase64(iv),
    authTagB64: uint8ArrayToBase64(authTag),
    sizeBytes: ciphertext.length,
  };
}

export async function encryptMediaFile(
  uri: string,
  base64UrlKey: string,
  options: { forcePureFallback?: boolean } = {},
): Promise<EncryptedTripMedia> {
  const rawB64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  if (!rawB64) {
    throw new Error('Could not read selected media file for encryption.');
  }
  const plainBytes = base64ToUint8Array(rawB64);
  return await encryptMediaBytes(plainBytes, base64UrlKey, options);
}

export async function decryptMediaBlob(
  ciphertext: Uint8Array | string,
  ivB64: string,
  authTagB64: string,
  base64UrlKey: string,
  options: { forcePureFallback?: boolean } = {},
): Promise<Uint8Array> {
  const keyBytes = base64UrlToBytes(base64UrlKey);
  const ctBytes =
    typeof ciphertext === 'string' ? base64ToUint8Array(ciphertext) : ciphertext;
  const ivBytes = base64ToUint8Array(ivB64);
  const tagBytes = base64ToUint8Array(authTagB64);
  return await decryptBytesWithAes256Key(ctBytes, ivBytes, tagBytes, keyBytes, {
    aad: TRIP_AAD,
    forcePureFallback: options.forcePureFallback,
  });
}
