import { isFeatureEnabled } from '@/src/config/features';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import {
  computeCosineSimilarity,
  DetectedFace,
  faceMatch,
  normalizeEmbedding,
} from '@/src/platform/faceMatch';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import {
  capsulesRepository,
  filterOutSealedMemories,
} from '@/src/features/retention/capsulesRepository';
import { uploadPhotoToSharedTrip } from '@/src/features/sharedTrips/sharedTripsService';

export const FACE_MATCH_CONSENT_COPY =
  'Face matching runs 100% on your phone. Your face data is never uploaded to any server.';
export const DEFAULT_FACE_MATCH_THRESHOLD = 0.65;

const KEY_FACE_MATCH_CONSENT = 'face_match_consent_v1';
const KEY_FACE_MATCH_RESULTS = 'face_match_results_v1';

export interface LocalFaceContact {
  contact_id: string;
  display_name: string;
  embedding_json: string;
  consent_granted_at: string;
  created_at: string;
}

export interface FaceMatchPhotoHit {
  itemId: string;
  memoryId: string;
  date: string;
  mediaUri: string;
  contactId: string;
  contactName: string;
  similarity: number;
}

export interface ParsedFaceIdQr {
  displayName: string;
  embedding: number[];
}

export function quantizeEmbedding(vector: number[], decimals = 3): number[] {
  const unit = normalizeEmbedding(vector);
  const scale = 10 ** decimals;
  return unit.map((v) => Math.round(v * scale) / scale);
}

export function buildFaceIdQrUri(params: {
  displayName: string;
  embedding: number[];
}): string {
  const cleanName = params.displayName.trim() || 'Friend';
  const q = quantizeEmbedding(params.embedding);
  if (q.length === 0) {
    throw new Error('Cannot encode an empty face embedding.');
  }
  return `tapaday://face?n=${encodeURIComponent(cleanName)}&v=${encodeURIComponent(JSON.stringify(q))}`;
}

export function parseFaceIdQrUri(rawUri: string): ParsedFaceIdQr {
  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith('tapaday://face')) {
    throw new Error('Invalid Face-ID QR code. Expected a tapaday://face link.');
  }
  const qIdx = trimmed.indexOf('?');
  const queryStr = qIdx >= 0 ? trimmed.slice(qIdx + 1) : '';
  const kv: Record<string, string> = {};
  for (const pair of queryStr.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    kv[decodeURIComponent(pair.slice(0, eq))] = decodeURIComponent(pair.slice(eq + 1));
  }

  const displayName = (kv.n || '').trim() || 'Friend';
  let parsedVec: unknown;
  try {
    parsedVec = JSON.parse(kv.v || '');
  } catch {
    throw new Error('Corrupted face embedding vector in QR code.');
  }
  if (!Array.isArray(parsedVec) || parsedVec.length < 2) {
    throw new Error('Face embedding vector in QR code is too short.');
  }
  const numericVec = parsedVec.map((x) => Number(x));
  const normalized = normalizeEmbedding(numericVec);
  if (normalized.length === 0) {
    throw new Error('Invalid zero-norm face embedding vector.');
  }
  return {
    displayName,
    embedding: normalized,
  };
}

export async function getFaceMatchConsentTimestamp(
  db: ILocalDb = localDb,
): Promise<string | null> {
  try {
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_app_settings WHERE key = ?`,
      [KEY_FACE_MATCH_CONSENT],
    );
    return row?.value || null;
  } catch {
    return null;
  }
}

export async function hasFaceMatchConsent(db: ILocalDb = localDb): Promise<boolean> {
  const ts = await getFaceMatchConsentTimestamp(db);
  return Boolean(ts);
}

export async function grantFaceMatchConsent(db: ILocalDb = localDb): Promise<string> {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [KEY_FACE_MATCH_CONSENT, now, now],
  );
  return now;
}

export async function listFaceContacts(db: ILocalDb = localDb): Promise<LocalFaceContact[]> {
  return await db.getAllAsync<LocalFaceContact>(
    `SELECT * FROM local_face_contacts ORDER BY created_at DESC`,
  );
}

export async function saveFaceContact(
  params: {
    displayName: string;
    embedding: number[];
    contactId?: string;
    consentGrantedAt?: string;
  },
  db: ILocalDb = localDb,
): Promise<LocalFaceContact> {
  const consentTs =
    params.consentGrantedAt || (await getFaceMatchConsentTimestamp(db));
  if (!consentTs) {
    throw new Error('Explicit user consent is required before storing face contacts.');
  }
  const normalized = normalizeEmbedding(params.embedding);
  if (normalized.length === 0) {
    throw new Error('Cannot save an empty face embedding.');
  }
  const now = new Date().toISOString();
  const contact: LocalFaceContact = {
    contact_id: params.contactId || crypto.generateUUID(),
    display_name: params.displayName.trim() || 'Friend',
    embedding_json: JSON.stringify(normalized),
    consent_granted_at: consentTs,
    created_at: now,
  };
  await db.runAsync(
    `INSERT OR REPLACE INTO local_face_contacts (contact_id, display_name, embedding_json, consent_granted_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    [
      contact.contact_id,
      contact.display_name,
      contact.embedding_json,
      contact.consent_granted_at,
      contact.created_at,
    ],
  );
  return contact;
}

export async function enrollSelfAndBuildFaceQr(
  options: { displayName: string; selfieUri: string },
  db: ILocalDb = localDb,
): Promise<{ qrUri: string; embedding: number[] }> {
  const consented = await hasFaceMatchConsent(db);
  if (!consented) {
    throw new Error('Please review and accept the on-device privacy notice first.');
  }
  if (!faceMatch.isAvailable()) {
    throw new Error(
      'Native face embedding module is not linked in this build. Enable a dev build with face-match support.',
    );
  }
  const vec = await faceMatch.extractFaceEmbedding(options.selfieUri);
  if (!vec || vec.length === 0) {
    throw new Error('Could not detect a clear face in the selected selfie.');
  }
  const qrUri = buildFaceIdQrUri({
    displayName: options.displayName,
    embedding: vec,
  });
  return { qrUri, embedding: vec };
}

export async function importFriendFaceQr(
  qrUri: string,
  db: ILocalDb = localDb,
): Promise<LocalFaceContact> {
  const consentTs = await getFaceMatchConsentTimestamp(db);
  if (!consentTs) {
    throw new Error('Please review and accept the on-device privacy notice first.');
  }
  const parsed = parseFaceIdQrUri(qrUri);
  return await saveFaceContact(
    {
      displayName: parsed.displayName,
      embedding: parsed.embedding,
      consentGrantedAt: consentTs,
    },
    db,
  );
}

export function matchFacesAgainstContacts(
  detectedFaces: DetectedFace[],
  contacts: LocalFaceContact[],
  threshold = DEFAULT_FACE_MATCH_THRESHOLD,
): { contact: LocalFaceContact; similarity: number } | null {
  let best: { contact: LocalFaceContact; similarity: number } | null = null;

  for (const contact of contacts) {
    let contactVec: number[] = [];
    try {
      const parsed = JSON.parse(contact.embedding_json);
      if (Array.isArray(parsed)) contactVec = parsed.map((n) => Number(n));
    } catch {
      continue;
    }
    if (contactVec.length === 0) continue;

    for (const face of detectedFaces) {
      if (!face.embedding || face.embedding.length === 0) continue;
      const sim = faceMatch.cosineSimilarity(face.embedding, contactVec);
      if (sim >= threshold && (!best || sim > best.similarity)) {
        best = { contact, similarity: sim };
      }
    }
  }

  return best;
}

export async function getStoredFaceMatchResults(
  db: ILocalDb = localDb,
): Promise<FaceMatchPhotoHit[]> {
  try {
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_app_settings WHERE key = ?`,
      [KEY_FACE_MATCH_RESULTS],
    );
    return row?.value ? (JSON.parse(row.value) as FaceMatchPhotoHit[]) : [];
  } catch {
    return [];
  }
}

export async function scanPhotosForFaceContacts(
  options: {
    contactId?: string;
    startDate?: string;
    endDate?: string;
    threshold?: number;
    db?: ILocalDb;
  } = {},
): Promise<FaceMatchPhotoHit[]> {
  if (!isFeatureEnabled('onDeviceFaceMatch')) {
    return [];
  }
  const db = options.db ?? localDb;
  if (!(await hasFaceMatchConsent(db))) {
    return [];
  }
  if (!faceMatch.isAvailable()) {
    return [];
  }

  const allContacts = await listFaceContacts(db);
  const contacts = options.contactId
    ? allContacts.filter((c) => c.contact_id === options.contactId)
    : allContacts;
  if (contacts.length === 0) return [];

  const [allMemories, allItems, sealedIds] = await Promise.all([
    localMemoryRepository.getAllMemories(),
    localMemoryRepository.getAllItems(),
    capsulesRepository.getSealedMemoryIds(),
  ]);

  const visibleMemories = filterOutSealedMemories(allMemories, sealedIds).filter((m) => {
    if (options.startDate && m.date < options.startDate) return false;
    if (options.endDate && m.date > options.endDate) return false;
    return true;
  });
  const memById = new Map(visibleMemories.map((m) => [m.id, m]));
  const threshold = options.threshold ?? DEFAULT_FACE_MATCH_THRESHOLD;

  const hits: FaceMatchPhotoHit[] = [];
  for (const item of allItems) {
    if (item.item_type !== 'photo' || !item.media_path) continue;
    const mem = memById.get(item.memory_id);
    if (!mem) continue;

    const faces = await faceMatch.detectFacesInPhoto(item.media_path);
    if (faces.length === 0) continue;

    // Evaluate against each matching contact (or pick highest contact match per photo)
    for (const contact of contacts) {
      let vec: number[] = [];
      try {
        const parsed = JSON.parse(contact.embedding_json);
        if (Array.isArray(parsed)) vec = parsed.map((n) => Number(n));
      } catch {
        continue;
      }
      if (vec.length === 0) continue;
      let bestSim = 0;
      for (const face of faces) {
        if (!face.embedding || face.embedding.length === 0) continue;
        const sim = computeCosineSimilarity(face.embedding, vec);
        if (sim > bestSim) bestSim = sim;
      }
      if (bestSim >= threshold) {
        hits.push({
          itemId: item.id,
          memoryId: mem.id,
          date: mem.date,
          mediaUri: item.media_path,
          contactId: contact.contact_id,
          contactName: contact.display_name,
          similarity: Math.round(bestSim * 1000) / 1000,
        });
      }
    }
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [KEY_FACE_MATCH_RESULTS, JSON.stringify(hits), new Date().toISOString()],
  );
  return hits;
}

export async function sendMatchedPhotosToTrip(
  params: {
    groupId: string;
    mediaUris: string[];
    relayUrl?: string;
  },
  db: ILocalDb = localDb,
): Promise<{ uploadedCount: number }> {
  if (!isFeatureEnabled('onDeviceFaceMatch')) {
    throw new Error('On-device face matching is disabled in this build.');
  }
  const uniqueUris = [...new Set(params.mediaUris.filter(Boolean))];
  if (uniqueUris.length === 0) {
    throw new Error('Select at least one matched photo before sending.');
  }

  let uploadedCount = 0;
  for (const uri of uniqueUris) {
    await uploadPhotoToSharedTrip(
      {
        groupId: params.groupId,
        localMediaUri: uri,
        relayUrl: params.relayUrl,
      },
      db,
    );
    uploadedCount++;
  }
  return { uploadedCount };
}

export async function deleteAllFaceMatchData(db: ILocalDb = localDb): Promise<{
  deletedContacts: number;
}> {
  const existing = await listFaceContacts(db).catch(() => []);
  await db.runAsync(`DELETE FROM local_face_contacts`);
  await db.runAsync(`DELETE FROM local_app_settings WHERE key = ?`, [KEY_FACE_MATCH_CONSENT]);
  await db.runAsync(`DELETE FROM local_app_settings WHERE key = ?`, [KEY_FACE_MATCH_RESULTS]);
  await db.runAsync(`DELETE FROM local_background_jobs WHERE job_type = ?`, ['face_match']);
  return { deletedContacts: existing.length };
}
