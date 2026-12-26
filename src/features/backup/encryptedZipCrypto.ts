import * as Crypto from 'expo-crypto';
import { strToU8 } from 'fflate';

export const ENCRYPTED_ENVELOPE_MAGIC = 'TADENC01';
export const ENCRYPTED_ENVELOPE_VERSION = 1;
export const DEFAULT_PBKDF2_ITERATIONS = 100_000;
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = 8 + 1 + 4 + SALT_LEN + IV_LEN; // 41 bytes
const AAD_BYTES = strToU8('tapaday-enc-v1');

// --- SHA-256 + HMAC-SHA256 + PBKDF2 pure-TS fallback (FIPS 180-4 / RFC 8018) ---

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(v: number, bits: number): number {
  return (v >>> bits) | (v << (32 - bits));
}

export function sha256Bytes(msg: Uint8Array): Uint8Array {
  const bitLen = msg.length * 8;
  const padLen = ((56 - ((msg.length + 1) % 64)) + 64) % 64;
  const padded = new Uint8Array(msg.length + 1 + padLen + 8);
  padded.set(msg, 0);
  padded[msg.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(padded.length - 4, bitLen >>> 0, false);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const W = new Uint32Array(64);

  for (let i = 0; i < padded.length; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = dv.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr32(W[t - 15], 7) ^ rotr32(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr32(W[t - 2], 17) ^ rotr32(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[t] + W[t]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outDv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outDv.setUint32(i * 4, H[i], false);
  return out;
}

function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const blockKey = new Uint8Array(64);
  if (key.length > 64) {
    blockKey.set(sha256Bytes(key), 0);
  } else {
    blockKey.set(key, 0);
  }
  const ipad = new Uint8Array(64 + msg.length);
  const opad = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i++) {
    ipad[i] = blockKey[i] ^ 0x36;
    opad[i] = blockKey[i] ^ 0x5c;
  }
  ipad.set(msg, 64);
  opad.set(sha256Bytes(ipad), 64);
  return sha256Bytes(opad);
}

function pbkdf2Sha256Pure(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
): Uint8Array {
  const keyBytes = strToU8(passphrase);
  const msg = new Uint8Array(salt.length + 4);
  msg.set(salt, 0);
  msg[salt.length + 3] = 1; // block index 1 (32 bytes needed)

  let u = hmacSha256(keyBytes, msg);
  const t = new Uint8Array(u);
  for (let i = 1; i < iterations; i++) {
    u = hmacSha256(keyBytes, u);
    for (let j = 0; j < 32; j++) {
      t[j] ^= u[j];
    }
  }
  return t;
}

// --- Pure-TS AES-256-GCM fallback (FIPS 197 + NIST SP 800-38D) ---

const AES_SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80];

function aes256ExpandKey(key: Uint8Array): Uint8Array {
  const rk = new Uint8Array(240);
  rk.set(key, 0);
  let bytesGenerated = 32;
  let rconIter = 0;
  const temp = new Uint8Array(4);

  while (bytesGenerated < 240) {
    for (let i = 0; i < 4; i++) temp[i] = rk[bytesGenerated - 4 + i];
    if (bytesGenerated % 32 === 0) {
      const t0 = temp[0];
      temp[0] = AES_SBOX[temp[1]] ^ AES_RCON[rconIter++];
      temp[1] = AES_SBOX[temp[2]];
      temp[2] = AES_SBOX[temp[3]];
      temp[3] = AES_SBOX[t0];
    } else if (bytesGenerated % 32 === 16) {
      for (let i = 0; i < 4; i++) temp[i] = AES_SBOX[temp[i]];
    }
    for (let i = 0; i < 4; i++) {
      rk[bytesGenerated] = rk[bytesGenerated - 32] ^ temp[i];
      bytesGenerated++;
    }
  }
  return rk;
}

function xtime(a: number): number {
  return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
}

function aes256EncryptBlock(rk: Uint8Array, input: Uint8Array): Uint8Array {
  const s = new Uint8Array(input);
  for (let i = 0; i < 16; i++) s[i] ^= rk[i];

  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];

    // ShiftRows
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;

    if (round < 14) {
      for (let c = 0; c < 4; c++) {
        const idx = c * 4;
        const a0 = s[idx], a1 = s[idx + 1], a2 = s[idx + 2], a3 = s[idx + 3];
        const xorAll = a0 ^ a1 ^ a2 ^ a3;
        s[idx] = a0 ^ xorAll ^ xtime(a0 ^ a1);
        s[idx + 1] = a1 ^ xorAll ^ xtime(a1 ^ a2);
        s[idx + 2] = a2 ^ xorAll ^ xtime(a2 ^ a3);
        s[idx + 3] = a3 ^ xorAll ^ xtime(a3 ^ a0);
      }
    }

    const rOff = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[rOff + i];
  }
  return s;
}

function gfMul128(X: Uint8Array, Y: Uint8Array): Uint8Array {
  const Z = new Uint8Array(16);
  const V = new Uint8Array(Y);
  for (let byteIdx = 0; byteIdx < 16; byteIdx++) {
    for (let bit = 7; bit >= 0; bit--) {
      if ((X[byteIdx] >> bit) & 1) {
        for (let i = 0; i < 16; i++) Z[i] ^= V[i];
      }
      const lsb = V[15] & 1;
      for (let i = 15; i > 0; i--) {
        V[i] = (V[i] >>> 1) | ((V[i - 1] & 1) << 7);
      }
      V[0] = V[0] >>> 1;
      if (lsb) V[0] ^= 0xe1;
    }
  }
  return Z;
}

function ghash(H: Uint8Array, aad: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  let y = new Uint8Array(16);
  const feedPadded = (data: Uint8Array) => {
    for (let i = 0; i < data.length; i += 16) {
      const block = new Uint8Array(16);
      block.set(data.subarray(i, Math.min(i + 16, data.length)), 0);
      for (let j = 0; j < 16; j++) y[j] ^= block[j];
      y = new Uint8Array(gfMul128(y, H));
    }
  };
  feedPadded(aad);
  feedPadded(ciphertext);

  const lenBlock = new Uint8Array(16);
  const dv = new DataView(lenBlock.buffer);
  const aadBits = aad.length * 8;
  const ctBits = ciphertext.length * 8;
  dv.setUint32(0, Math.floor(aadBits / 0x100000000), false);
  dv.setUint32(4, aadBits >>> 0, false);
  dv.setUint32(8, Math.floor(ctBits / 0x100000000), false);
  dv.setUint32(12, ctBits >>> 0, false);
  for (let j = 0; j < 16; j++) y[j] ^= lenBlock[j];
  return gfMul128(y, H);
}

function aes256GcmPure(
  mode: 'encrypt' | 'decrypt',
  key: Uint8Array,
  iv: Uint8Array,
  data: Uint8Array,
  aad: Uint8Array,
): Uint8Array {
  const rk = aes256ExpandKey(key);
  const H = aes256EncryptBlock(rk, new Uint8Array(16));

  const j0 = new Uint8Array(16);
  j0.set(iv, 0);
  j0[15] = 1;
  const sJ0 = aes256EncryptBlock(rk, j0);

  const ctr = new Uint8Array(j0);
  const incCtr = () => {
    for (let i = 15; i >= 12; i--) {
      ctr[i] = (ctr[i] + 1) & 0xff;
      if (ctr[i] !== 0) break;
    }
  };

  if (mode === 'encrypt') {
    const ct = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 16) {
      incCtr();
      const mask = aes256EncryptBlock(rk, ctr);
      const end = Math.min(16, data.length - i);
      for (let j = 0; j < end; j++) ct[i + j] = data[i + j] ^ mask[j];
    }
    const g = ghash(H, aad, ct);
    const out = new Uint8Array(ct.length + TAG_LEN);
    out.set(ct, 0);
    for (let i = 0; i < TAG_LEN; i++) out[ct.length + i] = g[i] ^ sJ0[i];
    return out;
  }

  if (data.length < TAG_LEN) {
    throw new Error('Ciphertext truncated.');
  }
  const ct = data.subarray(0, data.length - TAG_LEN);
  const receivedTag = data.subarray(data.length - TAG_LEN);
  const g = ghash(H, aad, ct);
  let diff = 0;
  for (let i = 0; i < TAG_LEN; i++) {
    diff |= (g[i] ^ sJ0[i]) ^ receivedTag[i];
  }
  if (diff !== 0) {
    throw new Error('AES-GCM authentication failed.');
  }

  const pt = new Uint8Array(ct.length);
  for (let i = 0; i < ct.length; i += 16) {
    incCtr();
    const mask = aes256EncryptBlock(rk, ctr);
    const end = Math.min(16, ct.length - i);
    for (let j = 0; j < end; j++) pt[i + j] = ct[i + j] ^ mask[j];
  }
  return pt;
}

function getSubtleCrypto(): SubtleCrypto | null {
  const subtle = globalThis?.crypto?.subtle;
  if (subtle && typeof subtle.importKey === 'function' && typeof subtle.encrypt === 'function') {
    return subtle;
  }
  return null;
}

async function getRandomBytes(length: number): Promise<Uint8Array> {
  if (typeof globalThis?.crypto?.getRandomValues === 'function') {
    return globalThis.crypto.getRandomValues(new Uint8Array(length));
  }
  return await Crypto.getRandomBytesAsync(length);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function aesGcmEncryptWithPassphrase(
  plaintext: Uint8Array,
  passphrase: string,
  salt: Uint8Array,
  iv: Uint8Array,
  iterations: number,
  forcePureFallback = false,
): Promise<Uint8Array> {
  const subtle = forcePureFallback ? null : getSubtleCrypto();
  if (subtle) {
    const baseKey = await subtle.importKey(
      'raw',
      toArrayBuffer(strToU8(passphrase)),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    const aesKey = await subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: toArrayBuffer(salt),
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt'],
    );
    const encrypted = await subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(AAD_BYTES), tagLength: 128 },
      aesKey,
      toArrayBuffer(plaintext),
    );
    return new Uint8Array(encrypted);
  }

  const key = pbkdf2Sha256Pure(passphrase, salt, iterations);
  return aes256GcmPure('encrypt', key, iv, plaintext, AAD_BYTES);
}

async function aesGcmDecryptWithPassphrase(
  ciphertextWithTag: Uint8Array,
  passphrase: string,
  salt: Uint8Array,
  iv: Uint8Array,
  iterations: number,
  forcePureFallback = false,
): Promise<Uint8Array> {
  const subtle = forcePureFallback ? null : getSubtleCrypto();
  if (subtle) {
    const baseKey = await subtle.importKey(
      'raw',
      toArrayBuffer(strToU8(passphrase)),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    const aesKey = await subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: toArrayBuffer(salt),
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const decrypted = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(AAD_BYTES), tagLength: 128 },
      aesKey,
      toArrayBuffer(ciphertextWithTag),
    );
    return new Uint8Array(decrypted);
  }

  const key = pbkdf2Sha256Pure(passphrase, salt, iterations);
  return aes256GcmPure('decrypt', key, iv, ciphertextWithTag, AAD_BYTES);
}

export async function generateRandomAes256KeyBytes(): Promise<Uint8Array> {
  return await getRandomBytes(32);
}

/**
 * Encrypts arbitrary binary bytes with a raw 256-bit AES-GCM key using WebCrypto
 * primary or pure-TS FIPS-197/SP-800-38D fallback.
 */
export async function encryptBytesWithAes256Key(
  plaintext: Uint8Array,
  keyBytes: Uint8Array,
  options: {
    iv?: Uint8Array;
    aad?: Uint8Array;
    forcePureFallback?: boolean;
  } = {},
): Promise<{ ciphertext: Uint8Array; iv: Uint8Array; authTag: Uint8Array }> {
  if (keyBytes.length !== 32) {
    throw new Error('AES-256-GCM requires a 32-byte encryption key.');
  }
  const iv = options.iv ?? (await getRandomBytes(IV_LEN));
  const aad = options.aad ?? AAD_BYTES;
  const subtle = options.forcePureFallback ? null : getSubtleCrypto();

  let combined: Uint8Array;
  if (subtle) {
    const aesKey = await subtle.importKey(
      'raw',
      toArrayBuffer(keyBytes),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt'],
    );
    const encrypted = await subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
        tagLength: 128,
      },
      aesKey,
      toArrayBuffer(plaintext),
    );
    combined = new Uint8Array(encrypted);
  } else {
    combined = aes256GcmPure('encrypt', keyBytes, iv, plaintext, aad);
  }

  return {
    ciphertext: combined.slice(0, combined.length - TAG_LEN),
    iv,
    authTag: combined.slice(combined.length - TAG_LEN),
  };
}

/**
 * Decrypts AES-256-GCM ciphertext + 16-byte authentication tag with a raw 256-bit key.
 */
export async function decryptBytesWithAes256Key(
  ciphertext: Uint8Array,
  iv: Uint8Array,
  authTag: Uint8Array,
  keyBytes: Uint8Array,
  options: {
    aad?: Uint8Array;
    forcePureFallback?: boolean;
  } = {},
): Promise<Uint8Array> {
  if (keyBytes.length !== 32) {
    throw new Error('AES-256-GCM requires a 32-byte decryption key.');
  }
  if (authTag.length !== TAG_LEN) {
    throw new Error('Invalid AES-GCM authentication tag length.');
  }
  const aad = options.aad ?? AAD_BYTES;
  const combined = new Uint8Array(ciphertext.length + TAG_LEN);
  combined.set(ciphertext, 0);
  combined.set(authTag, ciphertext.length);

  const subtle = options.forcePureFallback ? null : getSubtleCrypto();
  if (subtle) {
    const aesKey = await subtle.importKey(
      'raw',
      toArrayBuffer(keyBytes),
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const decrypted = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
        tagLength: 128,
      },
      aesKey,
      toArrayBuffer(combined),
    );
    return new Uint8Array(decrypted);
  }

  return aes256GcmPure('decrypt', keyBytes, iv, combined, aad);
}

export function isEncryptedBackupEnvelope(bytes: Uint8Array): boolean {
  if (bytes.length < HEADER_LEN + TAG_LEN) return false;
  for (let i = 0; i < ENCRYPTED_ENVELOPE_MAGIC.length; i++) {
    if (bytes[i] !== ENCRYPTED_ENVELOPE_MAGIC.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

/**
 * Encrypts raw ZIP backup bytes with a user passphrase using PBKDF2-HMAC-SHA256 + AES-256-GCM
 * before any data leaves the device.
 */
export async function encryptBackupEnvelope(
  zipBytes: Uint8Array,
  passphrase: string,
  options: {
    iterations?: number;
    salt?: Uint8Array;
    iv?: Uint8Array;
    forcePureFallback?: boolean;
  } = {},
): Promise<Uint8Array> {
  const cleanPassphrase = passphrase.trim();
  if (!cleanPassphrase) {
    throw new Error('Passphrase cannot be empty when encrypting backup.');
  }
  const iterations = options.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  const salt = options.salt ?? (await getRandomBytes(SALT_LEN));
  const iv = options.iv ?? (await getRandomBytes(IV_LEN));

  const encrypted = await aesGcmEncryptWithPassphrase(
    zipBytes,
    cleanPassphrase,
    salt,
    iv,
    iterations,
    options.forcePureFallback,
  );

  const envelope = new Uint8Array(HEADER_LEN + encrypted.length);
  envelope.set(strToU8(ENCRYPTED_ENVELOPE_MAGIC), 0);
  envelope[8] = ENCRYPTED_ENVELOPE_VERSION;
  new DataView(envelope.buffer).setUint32(9, iterations, false);
  envelope.set(salt, 13);
  envelope.set(iv, 29);
  envelope.set(encrypted, HEADER_LEN);
  return envelope;
}

export async function decryptBackupEnvelope(
  envelopeBytes: Uint8Array,
  passphrase: string,
  options: { forcePureFallback?: boolean } = {},
): Promise<Uint8Array> {
  if (!isEncryptedBackupEnvelope(envelopeBytes)) {
    throw new Error('Not a Tap a Day encrypted backup archive.');
  }
  const cleanPassphrase = passphrase.trim();
  if (!cleanPassphrase) {
    throw new Error('This encrypted backup requires your passphrase to unlock.');
  }
  const version = envelopeBytes[8];
  if (version !== ENCRYPTED_ENVELOPE_VERSION) {
    throw new Error(`Unsupported encrypted backup version: ${version}.`);
  }

  const iterations = new DataView(
    envelopeBytes.buffer,
    envelopeBytes.byteOffset,
    envelopeBytes.byteLength,
  ).getUint32(9, false);
  const salt = envelopeBytes.subarray(13, 29);
  const iv = envelopeBytes.subarray(29, 41);
  const ciphertext = envelopeBytes.subarray(HEADER_LEN);

  try {
    return await aesGcmDecryptWithPassphrase(
      ciphertext,
      cleanPassphrase,
      salt,
      iv,
      iterations,
      options.forcePureFallback,
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup.');
  }
}
