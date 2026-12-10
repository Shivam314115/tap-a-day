import { format, subDays, differenceInCalendarDays, parseISO, isValid } from 'date-fns';

export interface StreakInfo {
  current: number;
  longest: number;
  hasToday: boolean;
  isWelcomeBack?: boolean;
}

export interface DaysRememberedInfo {
  count: number;
  year: number;
  hasToday: boolean;
}

/**
 * Counts unique calendar days remembered in the reference year.
 * Pure positive total with zero loss or streak framing.
 */
export function countDaysRememberedInYear(
  dates: string[],
  referenceDate: Date | string = new Date(),
): DaysRememberedInfo {
  const refDate =
    typeof referenceDate === 'string'
      ? parseISO(referenceDate)
      : referenceDate;
  const targetYear = isValid(refDate) ? refDate.getFullYear() : new Date().getFullYear();
  const yearPrefix = `${targetYear}-`;
  const todayStr = isValid(refDate) ? format(refDate, 'yyyy-MM-dd') : '';

  if (!dates || dates.length === 0) {
    return { count: 0, year: targetYear, hasToday: false };
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const uniqueInYear = new Set<string>();
  for (const raw of dates) {
    const d = typeof raw === 'string' ? raw.split('T')[0].trim() : '';
    if (d.startsWith(yearPrefix) && dateRegex.test(d) && isValid(parseISO(d))) {
      uniqueInYear.add(d);
    }
  }

  return {
    count: uniqueInYear.size,
    year: targetYear,
    hasToday: todayStr ? uniqueInYear.has(todayStr) : false,
  };
}

/**
 * Calculates current streak, historical longest streak, whether today has a memory,
 * and the gentle "Welcome back" state.
 *
 * Invariants:
 * - Kind habit design: never shame users for missing days.
 * - When current streak is 0, isWelcomeBack is true (displays neutral "Welcome back" state).
 * - Duplicate entries on the same calendar day are consolidated.
 * - Timezone changes: dates are compared on calendar day boundaries.
 */
export function calculateStreak(
  dates: string[],
  referenceDate: Date | string = new Date(),
): StreakInfo {
  const refDate =
    typeof referenceDate === 'string'
      ? parseISO(referenceDate)
      : referenceDate;

  if (!dates || dates.length === 0) {
    return { current: 0, longest: 0, hasToday: false, isWelcomeBack: true };
  }

  // Sanitize dates to valid yyyy-MM-dd strings
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const validDates = dates
    .map((d) => (typeof d === 'string' ? d.split('T')[0].trim() : ''))
    .filter((d) => dateRegex.test(d) && isValid(parseISO(d)));

  if (validDates.length === 0) {
    return { current: 0, longest: 0, hasToday: false, isWelcomeBack: true };
  }

  const todayStr = format(refDate, 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(refDate, 1), 'yyyy-MM-dd');

  // Unique sorted dates ascending
  const uniqueDates = Array.from(new Set(validDates)).sort();
  const dateSet = new Set(uniqueDates);

  const hasToday = dateSet.has(todayStr);

  // 1. Current streak calculation:
  // Active if user has an entry today or yesterday (today remains open to continue)
  let current = 0;
  let checkDate = hasToday
    ? refDate
    : dateSet.has(yesterdayStr)
      ? subDays(refDate, 1)
      : null;

  if (checkDate) {
    while (true) {
      const dateStr = format(checkDate, 'yyyy-MM-dd');
      if (dateSet.has(dateStr)) {
        current++;
        checkDate = subDays(checkDate, 1);
      } else {
        break;
      }
    }
  }

  // 2. Longest streak calculation across all historical disjoint sequences
  let longest = 0;
  if (uniqueDates.length > 0) {
    let currentRun = 1;
    longest = 1;

    for (let i = 1; i < uniqueDates.length; i++) {
      const prev = parseISO(uniqueDates[i - 1]);
      const curr = parseISO(uniqueDates[i]);
      const diff = differenceInCalendarDays(curr, prev);

      if (diff === 1) {
        currentRun++;
      } else if (diff > 1) {
        currentRun = 1;
      }

      if (currentRun > longest) {
        longest = currentRun;
      }
    }
  }

  // Longest streak should always be at least as large as the current streak
  if (current > longest) {
    longest = current;
  }

  // 3. Kind habit design: "Welcome back" state when current streak is 0
  const isWelcomeBack = current === 0;

  return { current, longest, hasToday, isWelcomeBack };
}
