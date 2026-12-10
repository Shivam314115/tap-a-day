import { format } from 'date-fns';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { localMediaManager } from '@/src/features/media/localMediaManager';
import { notifications } from '@/src/platform/notifications';

// --- 4.3 Sound of the Day (5-second ambient capture) ---

export const SOUND_OF_DAY_MAX_SEC = 5;

export async function saveSoundOfTheDay(params: {
  sourceUri: string;
  durationSec: number;
  date?: string;
  caption?: string | null;
  db?: ILocalDb;
}): Promise<{ memoryId: string; itemId: string }> {
  const db = params.db ?? localDb;
  const repo = new LocalMemoryRepository(db);
  const dateStr = params.date ?? format(new Date(), 'yyyy-MM-dd');
  const now = new Date().toISOString();

  let mem = await repo.getMemoryByDate(dateStr);
  if (!mem) {
    mem = {
      id: crypto.generateUUID(),
      owner_id: 'local-user',
      date: dateStr,
      title: null,
      mood: null,
      is_highlight: false,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    };
    await repo.saveMemory(mem);
  }

  const storedVoice = await localMediaManager
    .saveCapturedVoice(params.sourceUri, params.durationSec)
    .catch(() => null);
  const copiedUri = storedVoice?.uri || params.sourceUri;

  const items = await repo.getItemsByMemoryId(mem.id);
  const itemId = crypto.generateUUID();
  await repo.saveItem({
    id: itemId,
    memory_id: mem.id,
    item_type: 'voice',
    text_content: params.caption?.trim() || 'Sound of the Day (5s ambient clip)',
    media_path: copiedUri,
    duration_sec: Math.min(SOUND_OF_DAY_MAX_SEC, Math.max(1, Math.round(params.durationSec))),
    latitude: null,
    longitude: null,
    place_name: null,
    media_source: 'app_folder',
    order_index: items.length,
    sync_status: 'synced',
    created_at: now,
    updated_at: now,
  });

  return { memoryId: mem.id, itemId };
}

export async function scheduleRandomAmbientSoundPrompt(
  enabled: boolean,
  rng: () => number = Math.random,
): Promise<string | null> {
  if (!enabled || !notifications.scheduleIdentifiedDailyNotificationAsync) {
    return null;
  }
  const hour = 10 + Math.floor(rng() * 10); // 10 AM – 7 PM
  const minute = Math.floor(rng() * 60);
  return notifications.scheduleIdentifiedDailyNotificationAsync(
    hour,
    minute,
    'Sound of the Day',
    'Pause and capture 5 seconds of where you are right now.',
    { route: '/capture-hub' },
  );
}

// --- 4.4 Rant Mode: deterministic transcript cleanup & zero-logged supportive check ---

const FILLER_REGEX =
  /\b(you know|i mean|kind of|sort of|um+|uh+|er+|ah+|hmm+|basically|literally|actually)\b,?\s*/gi;

export function cleanRantTranscript(rawText: string): string {
  const cleaned = rawText
    .replace(/\s+/g, ' ')
    .replace(FILLER_REGEX, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/([,.!?;:])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Remove immediate duplicate words ("and and")
  const dedupedWords = cleaned.replace(/\b(\w+)\s+\1\b/gi, '$1');

  // Capitalize first letter and start of sentences; ensure trailing punctuation
  const capitalized = dedupedWords
    .replace(/^\w/, (c) => c.toUpperCase())
    .replace(/([.!?]\s+)(\w)/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);

  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

/**
 * Pure ephemeral distress/crisis keyword check.
 * PRIVACY CONTRACT: Never log, store, emit telemetry, or persist any flag from this check.
 */
export function detectCrisisLanguage(text: string): boolean {
  if (!text || text.trim().length < 5) return false;
  const normalized = text.toLowerCase();
  const patterns = [
    /\bkill myself\b/,
    /\bend my life\b/,
    /\bwant to die\b/,
    /\bhurt myself\b/,
    /\bsuicid(e|al)\b/,
    /\bself[- ]?harm\b/,
    /\bcan't go on\b/,
  ];
  return patterns.some((re) => re.test(normalized));
}

export const DEFAULT_SUPPORT_RESOURCES_TEXT =
  'If you are going through a heavy moment, you deserve real care and someone in your corner:\n\n' +
  '• Reach out to a trusted friend, family member, or counselor.\n' +
  '• US / Canada: Call or text 988 (Suicide & Crisis Lifeline)\n' +
  '• UK: Call 111 or 116 123 (Samaritans)\n' +
  '• International directory: findahelpline.com (customizable — add local numbers below)';

const KEY_SUPPORT_RESOURCES = 'rant_support_resources_v1';

export async function loadSupportResourcesText(db: ILocalDb = localDb): Promise<string> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM local_app_settings WHERE key = ?`,
    [KEY_SUPPORT_RESOURCES],
  );
  return row?.value?.trim() ? row.value : DEFAULT_SUPPORT_RESOURCES_TEXT;
}

export async function saveSupportResourcesText(
  text: string,
  db: ILocalDb = localDb,
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [KEY_SUPPORT_RESOURCES, text.trim() || DEFAULT_SUPPORT_RESOURCES_TEXT, new Date().toISOString()],
  );
}

export async function saveOneLineRantResidue(params: {
  residueLine: string;
  date?: string;
  db?: ILocalDb;
}): Promise<boolean> {
  const line = params.residueLine.trim().slice(0, 240);
  if (!line) return false;
  const db = params.db ?? localDb;
  const repo = new LocalMemoryRepository(db);
  const dateStr = params.date ?? format(new Date(), 'yyyy-MM-dd');
  const now = new Date().toISOString();

  let mem = await repo.getMemoryByDate(dateStr);
  if (!mem) {
    mem = {
      id: crypto.generateUUID(),
      owner_id: 'local-user',
      date: dateStr,
      title: null,
      mood: null,
      is_highlight: false,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    };
    await repo.saveMemory(mem);
  }
  const items = await repo.getItemsByMemoryId(mem.id);
  await repo.saveItem({
    id: crypto.generateUUID(),
    memory_id: mem.id,
    item_type: 'text',
    text_content: line,
    media_path: null,
    latitude: null,
    longitude: null,
    place_name: null,
    order_index: items.length,
    sync_status: 'synced',
    created_at: now,
    updated_at: now,
  });
  return true;
}
