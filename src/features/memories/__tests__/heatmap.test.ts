import {
  getHeatmapLevel,
  getMonthHeatmapData,
  getYearHeatmapData,
  getYearStats,
} from '../heatmapUtils';

describe('Heatmap logic & level calculation (T9.1)', () => {
  describe('getHeatmapLevel function', () => {
    it('returns level 0 for 0 or negative items', () => {
      expect(getHeatmapLevel(0)).toBe(0);
      expect(getHeatmapLevel(-1)).toBe(0);
      expect(getHeatmapLevel(-100)).toBe(0);
    });

    it('returns level 1 for exactly 1 item', () => {
      expect(getHeatmapLevel(1)).toBe(1);
    });

    it('returns level 2 for 2 to 3 items', () => {
      expect(getHeatmapLevel(2)).toBe(2);
      expect(getHeatmapLevel(3)).toBe(2);
    });

    it('returns level 3 for 4 to 6 items', () => {
      expect(getHeatmapLevel(4)).toBe(3);
      expect(getHeatmapLevel(5)).toBe(3);
      expect(getHeatmapLevel(6)).toBe(3);
    });

    it('returns level 4 for 7 or more items', () => {
      expect(getHeatmapLevel(7)).toBe(4);
      expect(getHeatmapLevel(8)).toBe(4);
      expect(getHeatmapLevel(20)).toBe(4);
      expect(getHeatmapLevel(100)).toBe(4);
    });
  });

  describe('getMonthHeatmapData', () => {
    it('computes correct days for January 2026', () => {
      const data = getMonthHeatmapData(2026, 0, {
        '2026-01-01': 1,
        '2026-01-15': 5,
      });

      expect(data.monthIndex).toBe(0);
      expect(data.monthName).toBe('January');
      expect(data.totalDays).toBe(31);
      expect(data.activeDaysCount).toBe(2);
      expect(data.days).toHaveLength(31);

      const day1 = data.days[0];
      expect(day1.dateString).toBe('2026-01-01');
      expect(day1.count).toBe(1);
      expect(day1.level).toBe(1);

      const day15 = data.days[14];
      expect(day15.dateString).toBe('2026-01-15');
      expect(day15.count).toBe(5);
      expect(day15.level).toBe(3);

      const day2 = data.days[1];
      expect(day2.count).toBe(0);
      expect(day2.level).toBe(0);
    });

    it('handles leap year in February 2024 (29 days) vs 2026 (28 days)', () => {
      const feb2024 = getMonthHeatmapData(2024, 1);
      expect(feb2024.totalDays).toBe(29);

      const feb2026 = getMonthHeatmapData(2026, 1);
      expect(feb2026.totalDays).toBe(28);
    });
  });

  describe('getYearHeatmapData', () => {
    it('returns 12 months with correct indices', () => {
      const months = getYearHeatmapData(2026, {
        '2026-06-15': 8,
      });

      expect(months).toHaveLength(12);
      expect(months[0].monthName).toBe('January');
      expect(months[5].monthName).toBe('June');
      expect(months[11].monthName).toBe('December');

      const june15 = months[5].days.find((d) => d.dateString === '2026-06-15');
      expect(june15).toBeDefined();
      expect(june15?.count).toBe(8);
      expect(june15?.level).toBe(4);
    });
  });

  describe('getYearStats', () => {
    it('calculates total active days, items, and busiest day correctly', () => {
      const counts = {
        '2026-01-01': 2,
        '2026-01-02': 1,
        '2026-02-14': 7,
        '2026-07-04': 4,
        '2025-12-31': 10, // different year, should be ignored
      };

      const stats = getYearStats(2026, counts);
      expect(stats.year).toBe(2026);
      expect(stats.totalActiveDays).toBe(4);
      expect(stats.totalItems).toBe(14); // 2 + 1 + 7 + 4
      expect(stats.busiestDay).toEqual({
        date: '2026-02-14',
        count: 7,
      });
    });

    it('returns zero stats when no entries exist', () => {
      const stats = getYearStats(2026, {});
      expect(stats.totalActiveDays).toBe(0);
      expect(stats.totalItems).toBe(0);
      expect(stats.busiestDay).toBeNull();
    });
  });
});
