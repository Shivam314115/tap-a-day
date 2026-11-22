import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';

export const MAX_MEMORY_AGE_DAYS = 30;

/**
 * Returns true if the given date string (YYYY-MM-DD or ISO) is strictly older
 * than 30 days from today (calendar days difference > 30).
 * Such memories are read-only and cannot be inserted or edited.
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
