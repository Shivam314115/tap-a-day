import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { canAccessEntitlement, FEATURES } from '@/src/config/features';
import { notifications } from '@/src/platform/notifications';

export interface LocalCapsule {
  id: string;
  memory_id: string;
  unlock_date: string; // YYYY-MM-DD
  sealed_at: string;
  unlocked_at: string | null;
  hint: string | null;
  notification_id: string | null;
}

export const CAPSULE_HONESTY_DISCLOSURE =
  'Time capsules use an app-level lock inside Tap a Day, not cryptographic encryption. While sealed, the entry is hidden from Search, Echoes, Insights, AI, and the Day page.';

export function getLocalTodayDateString(now: Date = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

export function isCapsuleCurrentlySealed(
  capsule: Pick<LocalCapsule, 'unlock_date' | 'unlocked_at'>,
  todayStr: string = getLocalTodayDateString(),
): boolean {
  if (capsule.unlocked_at) return false;
  return capsule.unlock_date > todayStr;
}

export function getConfigurableFreeCapsuleLimit(): number {
  return FEATURES.timeCapsules.freeLimit ?? 1;
}

export function canSealMoreCapsules(
  activeSealedCount: number,
  options?: { freeLimit?: number; hasPlusEntitlement?: boolean },
): { allowed: boolean; activeCount: number; limit: number } {
  const limit = Math.max(0, options?.freeLimit ?? getConfigurableFreeCapsuleLimit());
  const hasPlus =
    options?.hasPlusEntitlement ?? canAccessEntitlement('plus');
  return {
    allowed: hasPlus || activeSealedCount < limit,
    activeCount: activeSealedCount,
    limit,
  };
}

export function filterOutSealedMemories<T extends { id: string }>(
  memories: T[],
  sealedMemoryIds: Set<string>,
): T[] {
  if (sealedMemoryIds.size === 0) return memories;
  return memories.filter((m) => !sealedMemoryIds.has(m.id));
}

export class CapsulesRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listCapsules(): Promise<LocalCapsule[]> {
    const rows = await this.db.getAllAsync<LocalCapsule>(
      `SELECT * FROM local_capsules ORDER BY unlock_date ASC`,
    );
    return rows.map((r) => ({
      id: r.id,
      memory_id: r.memory_id,
      unlock_date: r.unlock_date,
      sealed_at: r.sealed_at,
      unlocked_at: r.unlocked_at ?? null,
      hint: r.hint ?? null,
      notification_id: r.notification_id ?? null,
    }));
  }

  async getCapsuleForMemory(memoryId: string): Promise<LocalCapsule | null> {
    const row = await this.db.getFirstAsync<LocalCapsule>(
      `SELECT * FROM local_capsules WHERE memory_id = ?`,
      [memoryId],
    );
    if (!row) return null;
    return {
      id: row.id,
      memory_id: row.memory_id,
      unlock_date: row.unlock_date,
      sealed_at: row.sealed_at,
      unlocked_at: row.unlocked_at ?? null,
      hint: row.hint ?? null,
      notification_id: row.notification_id ?? null,
    };
  }

  async getSealedMemoryIds(todayStr: string = getLocalTodayDateString()): Promise<Set<string>> {
    const all = await this.listCapsules();
    const ids = new Set<string>();
    for (const c of all) {
      if (isCapsuleCurrentlySealed(c, todayStr)) {
        ids.add(c.memory_id);
      }
    }
    return ids;
  }

  async isMemorySealed(
    memoryId: string,
    todayStr: string = getLocalTodayDateString(),
  ): Promise<{ sealed: boolean; capsule: LocalCapsule | null }> {
    const cap = await this.getCapsuleForMemory(memoryId);
    if (!cap) return { sealed: false, capsule: null };
    return { sealed: isCapsuleCurrentlySealed(cap, todayStr), capsule: cap };
  }

  async sealMemory(input: {
    memoryId: string;
    unlockDate: string;
    hint?: string | null;
    todayStr?: string;
    hasPlusEntitlement?: boolean;
    freeLimit?: number;
  }): Promise<{ success: boolean; capsule?: LocalCapsule; error?: string }> {
    const todayStr = input.todayStr ?? getLocalTodayDateString();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.unlockDate) || input.unlockDate <= todayStr) {
      return {
        success: false,
        error: 'Choose a future unlock date so your Time Capsule stays sealed at least one day.',
      };
    }

    const existing = await this.getCapsuleForMemory(input.memoryId);
    const all = await this.listCapsules();
    const activeSealedCount = all.filter(
      (c) => c.memory_id !== input.memoryId && isCapsuleCurrentlySealed(c, todayStr),
    ).length;

    const gate = canSealMoreCapsules(activeSealedCount, {
      freeLimit: input.freeLimit,
      hasPlusEntitlement: input.hasPlusEntitlement,
    });
    if (!gate.allowed) {
      return {
        success: false,
        error: `Free plan allows ${gate.limit} active Time Capsule at a time.`,
      };
    }

    if (existing?.notification_id && notifications.cancelScheduledNotificationAsync) {
      await notifications.cancelScheduledNotificationAsync(existing.notification_id);
    }

    let notificationId: string | null = null;
    if (notifications.scheduleDateNotificationAsync) {
      const triggerAt = parseISO(`${input.unlockDate}T09:00:00`);
      if (!isNaN(triggerAt.getTime()) && triggerAt.getTime() > Date.now()) {
        notificationId = await notifications.scheduleDateNotificationAsync(
          triggerAt,
          'A Time Capsule just unlocked',
          `Your sealed journal page from ${input.unlockDate} is ready to open.`,
          { route: '/retention' },
        );
      }
    }

    const now = new Date().toISOString();
    const capsule: LocalCapsule = {
      id: existing?.id ?? crypto.generateUUID(),
      memory_id: input.memoryId,
      unlock_date: input.unlockDate,
      sealed_at: now,
      unlocked_at: null,
      hint: input.hint?.trim() || null,
      notification_id: notificationId,
    };

    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_capsules (id, memory_id, unlock_date, sealed_at, unlocked_at, hint, notification_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        capsule.id,
        capsule.memory_id,
        capsule.unlock_date,
        capsule.sealed_at,
        capsule.unlocked_at,
        capsule.hint,
        capsule.notification_id,
      ],
    );

    return { success: true, capsule };
  }

  /**
   * Unlocks any capsules whose unlock date has arrived and returns ones held >= 365 days.
   */
  async unlockDueCapsules(todayStr: string = getLocalTodayDateString()): Promise<{
    unlockedCount: number;
    openedAfterOneYearCount: number;
  }> {
    const all = await this.listCapsules();
    let unlockedCount = 0;
    let openedAfterOneYearCount = 0;
    const now = new Date().toISOString();

    for (const c of all) {
      if (!c.unlocked_at && c.unlock_date <= todayStr) {
        await this.db.runAsync(
          `UPDATE local_capsules SET unlocked_at = ? WHERE id = ?`,
          [now, c.id],
        );
        unlockedCount++;
        const sealedDay = parseISO(c.sealed_at.slice(0, 10));
        const unlockDay = parseISO(todayStr);
        if (differenceInCalendarDays(unlockDay, sealedDay) >= 365) {
          openedAfterOneYearCount++;
        }
      } else if (c.unlocked_at) {
        const sealedDay = parseISO(c.sealed_at.slice(0, 10));
        const unlockDay = parseISO(c.unlocked_at.slice(0, 10));
        if (differenceInCalendarDays(unlockDay, sealedDay) >= 365) {
          openedAfterOneYearCount++;
        }
      }
    }

    return { unlockedCount, openedAfterOneYearCount };
  }
}

export const capsulesRepository = new CapsulesRepository();
