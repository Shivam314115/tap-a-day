import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';
import { useCallback, useState } from 'react';
import { create } from 'zustand';

export const MAX_MEMORY_AGE_DAYS = 30;

/**
 * Returns true if the given date string (YYYY-MM-DD or ISO) is strictly older
 * than 30 days from today (calendar days difference > 30).
 * Archived memories default to read-only until explicitly unlocked for edits.
 */
export function isMemoryDateLocked(dateString: string, referenceDate: Date = new Date()): boolean {
  if (!dateString) return false;
  try {
    const memoryDate = parseISO(dateString);
    if (isNaN(memoryDate.getTime())) {
      return false;
    }
    const daysDiff = differenceInCalendarDays(startOfDay(referenceDate), startOfDay(memoryDate));
    return daysDiff > MAX_MEMORY_AGE_DAYS;
  } catch {
    return false;
  }
}

interface ArchiveUnlockState {
  unlockedDates: Record<string, true>;
  unlockDate: (dateString: string) => void;
  lockDate: (dateString: string) => void;
  reset: () => void;
}

/**
 * Session-only unlock state for archived (30+ day old) memories.
 * Re-locks automatically on cold start so old entries stay protected against accidental edits.
 */
export const useArchiveUnlockStore = create<ArchiveUnlockState>((set) => ({
  unlockedDates: {},
  unlockDate: (dateString) =>
    set((state) => ({
      unlockedDates: { ...state.unlockedDates, [dateString]: true },
    })),
  lockDate: (dateString) =>
    set((state) => {
      if (!state.unlockedDates[dateString]) return state;
      const next = { ...state.unlockedDates };
      delete next[dateString];
      return { unlockedDates: next };
    }),
  reset: () => set({ unlockedDates: {} }),
}));

export function useSoftArchiveLock(dateString: string) {
  const isArchived = isMemoryDateLocked(dateString);
  const isUnlocked = useArchiveUnlockStore((s) => Boolean(s.unlockedDates[dateString]));
  const unlockDate = useArchiveUnlockStore((s) => s.unlockDate);
  const [confirmUnlockVisible, setConfirmUnlockVisible] = useState(false);

  const requestUnlock = useCallback(() => {
    setConfirmUnlockVisible(true);
  }, []);

  const cancelUnlock = useCallback(() => {
    setConfirmUnlockVisible(false);
  }, []);

  const confirmUnlock = useCallback(() => {
    unlockDate(dateString);
    setConfirmUnlockVisible(false);
  }, [dateString, unlockDate]);

  return {
    isArchived,
    isUnlocked,
    isLocked: isArchived && !isUnlocked,
    confirmUnlockVisible,
    requestUnlock,
    cancelUnlock,
    confirmUnlock,
  };
}
