import { format, subYears } from 'date-fns';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';
import { countDaysRememberedInYear } from '@/src/features/memories/streak';
import { filterOutSealedMemories, getLocalTodayDateString } from './capsulesRepository';

// --- 3.3 Memory Roulette ---

export type RouletteMode = 'any' | 'weighted_photo_mood';

export function pickRouletteMemory(params: {
  memories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  sealedMemoryIds: Set<string>;
  mode?: RouletteMode;
  todayStr?: string;
  randomFn?: () => number;
}): LocalMemory | null {
  const todayStr = params.todayStr ?? getLocalTodayDateString();
  const mode = params.mode ?? 'any';
  const rng = params.randomFn ?? Math.random;

  const pastVisible = filterOutSealedMemories(params.memories, params.sealedMemoryIds).filter(
    (m) => m.date < todayStr,
  );
  if (pastVisible.length === 0) return null;

  if (mode === 'any') {
    const idx = Math.floor(rng() * pastVisible.length);
    return pastVisible[Math.min(idx, pastVisible.length - 1)];
  }

  const weights = pastVisible.map((m) => {
    const items = params.itemsByMemoryId.get(m.id) ?? [];
    const hasPhoto = items.some((i) => i.item_type === 'photo');
    const isHighMood = m.mood === 'happy' || m.mood === 'excited' || m.mood === 'grateful';
    let w = 1;
    if (hasPhoto) w += 2;
    if (isHighMood) w += 1.5;
    if (m.is_highlight) w += 1;
    return w;
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let target = rng() * totalWeight;
  for (let i = 0; i < pastVisible.length; i++) {
    target -= weights[i];
    if (target <= 0) return pastVisible[i];
  }
  return pastVisible[pastVisible.length - 1];
}

// --- 3.9 Cringe or Proud ---

export type CringeProudVerdict = 'cringe' | 'proud';

export interface CringeProudRecord {
  id: string;
  memory_id: string;
  verdict: CringeProudVerdict;
  reviewed_at: string;
}

export interface CringeProudTrendBucket {
  period: string; // YYYY-MM or YYYY
  proud: number;
  cringe: number;
}

export function pickCringeOrProudCandidate(params: {
  memories: LocalMemory[];
  reviewedMemoryIds: Set<string>;
  sealedMemoryIds: Set<string>;
  referenceDate?: Date;
}): { memory: LocalMemory; isAtLeastTwoYearsOld: boolean } | null {
  const refDate = params.referenceDate ?? new Date();
  const twoYearsCutoff = format(subYears(refDate, 2), 'yyyy-MM-dd');
  const todayStr = getLocalTodayDateString(refDate);

  const visiblePast = filterOutSealedMemories(params.memories, params.sealedMemoryIds)
    .filter((m) => m.date < todayStr)
    .sort((a, b) => a.date.localeCompare(b.date)); // Oldest first

  if (visiblePast.length === 0) return null;

  const twoYearsPlusUnreviewed = visiblePast.find(
    (m) => m.date <= twoYearsCutoff && !params.reviewedMemoryIds.has(m.id),
  );
  if (twoYearsPlusUnreviewed) {
    return { memory: twoYearsPlusUnreviewed, isAtLeastTwoYearsOld: true };
  }

  const oldestUnreviewed = visiblePast.find((m) => !params.reviewedMemoryIds.has(m.id));
  if (oldestUnreviewed) {
    return {
      memory: oldestUnreviewed,
      isAtLeastTwoYearsOld: oldestUnreviewed.date <= twoYearsCutoff,
    };
  }

  const fallback = visiblePast[0];
  return {
    memory: fallback,
    isAtLeastTwoYearsOld: fallback.date <= twoYearsCutoff,
  };
}

export function summarizeCringeProudTally(records: CringeProudRecord[]): {
  proudCount: number;
  cringeCount: number;
  total: number;
  trend: CringeProudTrendBucket[];
} {
  let proudCount = 0;
  let cringeCount = 0;
  const buckets = new Map<string, CringeProudTrendBucket>();

  for (const r of records) {
    if (r.verdict === 'proud') proudCount++;
    else cringeCount++;
    const period = r.reviewed_at.slice(0, 7);
    const bucket = buckets.get(period) ?? { period, proud: 0, cringe: 0 };
    if (r.verdict === 'proud') bucket.proud++;
    else bucket.cringe++;
    buckets.set(period, bucket);
  }

  return {
    proudCount,
    cringeCount,
    total: records.length,
    trend: Array.from(buckets.values()).sort((a, b) => a.period.localeCompare(b.period)),
  };
}

export class CringeProudRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listVotes(): Promise<CringeProudRecord[]> {
    return this.db.getAllAsync<CringeProudRecord>(
      `SELECT * FROM local_cringe_proud ORDER BY reviewed_at DESC`,
    );
  }

  async saveVote(memoryId: string, verdict: CringeProudVerdict): Promise<CringeProudRecord> {
    const existing = await this.db.getFirstAsync<CringeProudRecord>(
      `SELECT * FROM local_cringe_proud WHERE memory_id = ?`,
      [memoryId],
    );
    const record: CringeProudRecord = {
      id: existing?.id ?? crypto.generateUUID(),
      memory_id: memoryId,
      verdict,
      reviewed_at: new Date().toISOString(),
    };
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_cringe_proud (id, memory_id, verdict, reviewed_at) VALUES (?, ?, ?, ?)`,
      [record.id, record.memory_id, record.verdict, record.reviewed_at],
    );
    return record;
  }
}

export const cringeProudRepository = new CringeProudRepository();

// --- 3.10 Collectible Seals (positive milestones, zero loss states) ---

export interface SealDefinition {
  key: string;
  title: string;
  description: string;
  icon: string;
}

export interface UnlockedSeal extends SealDefinition {
  unlockedAt: string | null;
  unlocked: boolean;
}

export const COLLECTIBLE_SEALS: SealDefinition[] = [
  {
    key: 'first_memory',
    title: 'First Page Inked',
    description: 'Saved your very first day in Tap a Day.',
    icon: 'bookmark-outline',
  },
  {
    key: 'first_voice_memo',
    title: 'Voice Keeper',
    description: 'Recorded your first audio reflection.',
    icon: 'mic-outline',
  },
  {
    key: 'days_25',
    title: '25 Days Remembered',
    description: 'Recorded 25 distinct calendar days.',
    icon: 'leaf-outline',
  },
  {
    key: 'days_100',
    title: 'Century Wax Seal',
    description: 'Remembered 100 days across your shelf.',
    icon: 'ribbon-outline',
  },
  {
    key: 'capsule_opened_1yr',
    title: 'Year-Long Timekeeper',
    description: 'Unlocked a Time Capsule after waiting at least one year.',
    icon: 'hourglass-outline',
  },
  {
    key: 'chapter_created_1',
    title: 'Chapter Binder',
    description: 'Bound a named date range into a Chapter.',
    icon: 'book-outline',
  },
  {
    key: 'reflection_5',
    title: 'Honest Lookback',
    description: 'Reflected on 5 past memories in Cringe or Proud.',
    icon: 'sparkles-outline',
  },
];

export class CollectibleSealsRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listUnlockedRows(): Promise<{ seal_key: string; unlocked_at: string }[]> {
    return this.db.getAllAsync<{ seal_key: string; unlocked_at: string }>(
      `SELECT seal_key, unlocked_at FROM local_seals ORDER BY unlocked_at ASC`,
    );
  }

  /**
   * Idempotently unlocks milestone seals that match stored counts. Never revokes seals.
   */
  async evaluateAndUnlockSeals(stats: {
    memories: LocalMemory[];
    hasVoiceMemo: boolean;
    openedAfterOneYearCount: number;
    chaptersCount: number;
    cringeProudCount: number;
  }): Promise<UnlockedSeal[]> {
    const existingRows = await this.listUnlockedRows();
    const existingMap = new Map(existingRows.map((r) => [r.seal_key, r.unlocked_at]));
    const uniqueDays = new Set(stats.memories.map((m) => m.date)).size;
    const daysThisYear = countDaysRememberedInYear(
      stats.memories.map((m) => m.date),
      new Date(),
    ).count;

    const earnedKeys: string[] = [];
    if (stats.memories.length >= 1) earnedKeys.push('first_memory');
    if (stats.hasVoiceMemo) earnedKeys.push('first_voice_memo');
    if (uniqueDays >= 25 || daysThisYear >= 25) earnedKeys.push('days_25');
    if (uniqueDays >= 100) earnedKeys.push('days_100');
    if (stats.openedAfterOneYearCount >= 1) earnedKeys.push('capsule_opened_1yr');
    if (stats.chaptersCount >= 1) earnedKeys.push('chapter_created_1');
    if (stats.cringeProudCount >= 5) earnedKeys.push('reflection_5');

    const now = new Date().toISOString();
    for (const key of earnedKeys) {
      if (!existingMap.has(key)) {
        await this.db.runAsync(
          `INSERT OR REPLACE INTO local_seals (seal_key, unlocked_at, trigger_memory_id) VALUES (?, ?, ?)`,
          [key, now, null],
        );
        existingMap.set(key, now);
      }
    }

    return COLLECTIBLE_SEALS.map((def) => ({
      ...def,
      unlocked: existingMap.has(def.key),
      unlockedAt: existingMap.get(def.key) ?? null,
    }));
  }
}

export const collectibleSealsRepository = new CollectibleSealsRepository();
