import { format, subDays, differenceInCalendarDays, parseISO } from 'date-fns';

export interface StreakInfo {
  current: number;
  longest: number;
  hasToday: boolean;
}

export function calculateStreak(
  dates: string[],
  referenceDate: Date = new Date(),
): StreakInfo {
  if (!dates || dates.length === 0) {
    return { current: 0, longest: 0, hasToday: false };
  }

  const todayStr = format(referenceDate, 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(referenceDate, 1), 'yyyy-MM-dd');

  // Unique sorted dates
  const uniqueDates = Array.from(new Set(dates)).sort();
  const dateSet = new Set(uniqueDates);

  const hasToday = dateSet.has(todayStr);

  // 1. Current streak
  let current = 0;
  let checkDate = hasToday
    ? referenceDate
    : dateSet.has(yesterdayStr)
      ? subDays(referenceDate, 1)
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

  // 2. Longest streak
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

  return { current, longest, hasToday };
}
