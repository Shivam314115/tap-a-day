import {
  format,
  startOfMonth,
  getDay,
  getDaysInMonth,
} from 'date-fns';
import { HeatmapLevel, getHeatmapLevel } from '@/src/theme';

export { HeatmapLevel, getHeatmapLevel };

export interface HeatmapDayData {
  dayNumber: number;
  dateString: string; // YYYY-MM-DD
  count: number;
  level: HeatmapLevel;
}

export interface MonthHeatmapData {
  monthIndex: number; // 0-11
  monthName: string; // "January", etc.
  startDayOffset: number; // 0 (Sun) to 6 (Sat)
  totalDays: number;
  activeDaysCount: number;
  days: HeatmapDayData[];
}

export interface YearStatsData {
  year: number;
  totalActiveDays: number;
  totalItems: number;
  busiestDay: { date: string; count: number } | null;
}

/**
 * Computes month heat-map grid data including leading blank day offsets and day cells.
 */
export function getMonthHeatmapData(
  year: number,
  monthIndex: number,
  countsByDate: Record<string, number> = {},
): MonthHeatmapData {
  const monthDate = new Date(year, monthIndex, 1);
  const monthName = format(monthDate, 'MMMM');
  const startDayOffset = getDay(startOfMonth(monthDate));
  const totalDays = getDaysInMonth(monthDate);

  const days: HeatmapDayData[] = [];
  let activeDaysCount = 0;

  for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
    const dayDate = new Date(year, monthIndex, dayNum);
    const dateString = format(dayDate, 'yyyy-MM-dd');
    const count = countsByDate[dateString] || 0;
    const level = getHeatmapLevel(count);

    if (count > 0) {
      activeDaysCount++;
    }

    days.push({
      dayNumber: dayNum,
      dateString,
      count,
      level,
    });
  }

  return {
    monthIndex,
    monthName,
    startDayOffset,
    totalDays,
    activeDaysCount,
    days,
  };
}

/**
 * Computes 12 months of heat-map data for an entire year.
 */
export function getYearHeatmapData(
  year: number,
  countsByDate: Record<string, number> = {},
): MonthHeatmapData[] {
  const months: MonthHeatmapData[] = [];
  for (let m = 0; m < 12; m++) {
    months.push(getMonthHeatmapData(year, m, countsByDate));
  }
  return months;
}

/**
 * Computes summary statistics for a given year.
 */
export function getYearStats(
  year: number,
  countsByDate: Record<string, number> = {},
): YearStatsData {
  let totalActiveDays = 0;
  let totalItems = 0;
  let busiestDay: { date: string; count: number } | null = null;

  const yearPrefix = `${year}-`;

  for (const [date, count] of Object.entries(countsByDate)) {
    if (date.startsWith(yearPrefix) && count > 0) {
      totalActiveDays++;
      totalItems += count;

      if (!busiestDay || count > busiestDay.count) {
        busiestDay = { date, count };
      }
    }
  }

  return {
    year,
    totalActiveDays,
    totalItems,
    busiestDay,
  };
}
