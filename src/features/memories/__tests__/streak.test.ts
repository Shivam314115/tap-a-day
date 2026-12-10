import { calculateStreak, countDaysRememberedInYear } from '../streak';

describe('calculateStreak and Welcome back state (T11.2)', () => {
  const refDate = new Date('2026-11-22T10:00:00Z');

  describe('Edge cases and empty dates', () => {
    it('handles empty dates array gracefully with Welcome back state', () => {
      const result = calculateStreak([], refDate);
      expect(result).toEqual({
        current: 0,
        longest: 0,
        hasToday: false,
        isWelcomeBack: true,
      });
    });

    it('handles malformed or invalid date strings by filtering them out', () => {
      const result = calculateStreak(['not-a-date', '', '2026-99-99'], refDate);
      expect(result).toEqual({
        current: 0,
        longest: 0,
        hasToday: false,
        isWelcomeBack: true,
      });
    });

    it('handles full ISO timestamps by extracting the date part', () => {
      const result = calculateStreak(
        ['2026-11-21T18:30:00.000Z', '2026-11-22T08:15:00.000Z'],
        refDate,
      );
      expect(result).toEqual({
        current: 2,
        longest: 2,
        hasToday: true,
        isWelcomeBack: false,
      });
    });
  });

  describe('Active streaks', () => {
    it('recognizes today single-day memory', () => {
      const result = calculateStreak(['2026-11-22'], refDate);
      expect(result).toEqual({
        current: 1,
        longest: 1,
        hasToday: true,
        isWelcomeBack: false,
      });
    });

    it('keeps streak alive when yesterday is recorded and today is not yet recorded', () => {
      const result = calculateStreak(['2026-11-21'], refDate);
      expect(result).toEqual({
        current: 1,
        longest: 1,
        hasToday: false,
        isWelcomeBack: false,
      });
    });

    it('accumulates consecutive days ending today', () => {
      const dates = ['2026-11-20', '2026-11-21', '2026-11-22'];
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 3,
        longest: 3,
        hasToday: true,
        isWelcomeBack: false,
      });
    });

    it('accumulates consecutive days ending yesterday', () => {
      const dates = ['2026-11-19', '2026-11-20', '2026-11-21'];
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 3,
        longest: 3,
        hasToday: false,
        isWelcomeBack: false,
      });
    });

    it('deduplicates multiple entries on the same calendar day', () => {
      const dates = [
        '2026-11-20',
        '2026-11-20',
        '2026-11-21',
        '2026-11-21',
        '2026-11-22',
        '2026-11-22',
      ];
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 3,
        longest: 3,
        hasToday: true,
        isWelcomeBack: false,
      });
    });

    it('correctly handles out-of-order date inputs', () => {
      const dates = ['2026-11-22', '2026-11-20', '2026-11-21'];
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 3,
        longest: 3,
        hasToday: true,
        isWelcomeBack: false,
      });
    });
  });

  describe('Gaps and "Welcome back" state (T11.2)', () => {
    it('sets isWelcomeBack to true on a 2-day gap (last entry 2 days ago)', () => {
      const dates = ['2026-11-20']; // Gap on 2026-11-21 and 2026-11-22
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 0,
        longest: 1,
        hasToday: false,
        isWelcomeBack: true,
      });
    });

    it('sets isWelcomeBack to true on a 7-day gap while preserving longest streak', () => {
      const dates = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 0,
        longest: 4,
        hasToday: false,
        isWelcomeBack: true,
      });
    });

    it('sets isWelcomeBack to true on a 30-day hiatus', () => {
      const dates = ['2026-10-01', '2026-10-02', '2026-10-03'];
      const result = calculateStreak(dates, refDate);
      expect(result).toEqual({
        current: 0,
        longest: 3,
        hasToday: false,
        isWelcomeBack: true,
      });
    });

    it('switches from Welcome back to active streak as soon as user records today', () => {
      // Before adding today: gap since 2026-11-15
      const beforeDates = ['2026-11-14', '2026-11-15'];
      const beforeResult = calculateStreak(beforeDates, refDate);
      expect(beforeResult.isWelcomeBack).toBe(true);
      expect(beforeResult.current).toBe(0);

      // User adds entry today
      const afterDates = [...beforeDates, '2026-11-22'];
      const afterResult = calculateStreak(afterDates, refDate);
      expect(afterResult.isWelcomeBack).toBe(false);
      expect(afterResult.current).toBe(1);
      expect(afterResult.hasToday).toBe(true);
      expect(afterResult.longest).toBe(2); // Preserves earlier 2-day streak
    });
  });

  describe('Longest streak across multiple disjoint streaks (T11.2)', () => {
    it('accurately identifies longest streak when earlier streak is greater than current', () => {
      // 5-day streak in January, 2-day streak in June, 3-day active streak in November
      const dates = [
        '2026-01-01',
        '2026-01-02',
        '2026-01-03',
        '2026-01-04',
        '2026-01-05',
        '2026-06-10',
        '2026-06-11',
        '2026-11-20',
        '2026-11-21',
        '2026-11-22',
      ];
      const result = calculateStreak(dates, refDate);
      expect(result.current).toBe(3);
      expect(result.longest).toBe(5);
      expect(result.hasToday).toBe(true);
      expect(result.isWelcomeBack).toBe(false);
    });

    it('updates longest streak when current streak surpasses all previous streaks', () => {
      const dates = [
        '2026-01-01',
        '2026-01-02', // 2-day streak in Jan
        '2026-11-19',
        '2026-11-20',
        '2026-11-21',
        '2026-11-22', // 4-day streak now
      ];
      const result = calculateStreak(dates, refDate);
      expect(result.current).toBe(4);
      expect(result.longest).toBe(4);
      expect(result.hasToday).toBe(true);
    });

    it('computes longest = 1 when entries are scattered with gaps between every day', () => {
      const dates = ['2026-11-01', '2026-11-05', '2026-11-10', '2026-11-15'];
      const result = calculateStreak(dates, refDate);
      expect(result.current).toBe(0);
      expect(result.longest).toBe(1);
      expect(result.isWelcomeBack).toBe(true);
    });
  });

  describe('Timezone and calendar boundary transitions (T11.2)', () => {
    it('accepts string referenceDate directly without timezone distortion', () => {
      const result = calculateStreak(['2026-11-22'], '2026-11-22');
      expect(result.current).toBe(1);
      expect(result.hasToday).toBe(true);
      expect(result.isWelcomeBack).toBe(false);
    });

    it('handles leap year calendar transition seamlessly (Feb 28 -> Feb 29 -> Mar 1)', () => {
      const leapRef = new Date('2024-03-01T12:00:00Z');
      const dates = ['2024-02-28', '2024-02-29', '2024-03-01'];
      const result = calculateStreak(dates, leapRef);
      expect(result.current).toBe(3);
      expect(result.longest).toBe(3);
      expect(result.hasToday).toBe(true);
    });

    it('handles year boundary transition seamlessly (Dec 31 -> Jan 1)', () => {
      const newYearRef = new Date('2027-01-01T10:00:00Z');
      const dates = ['2026-12-30', '2026-12-31', '2027-01-01'];
      const result = calculateStreak(dates, newYearRef);
      expect(result.current).toBe(3);
      expect(result.longest).toBe(3);
      expect(result.hasToday).toBe(true);
    });

    it('handles timezone change where user reference date shifts to the next day', () => {
      // User recorded in London on 2026-11-21
      // User travels to Tokyo where local time is 2026-11-22
      const tokyoRef = new Date('2026-11-22T04:00:00Z');
      const dates = ['2026-11-21'];
      const result = calculateStreak(dates, tokyoRef);
      // In Tokyo, 2026-11-21 was yesterday: streak is alive!
      expect(result.current).toBe(1);
      expect(result.hasToday).toBe(false);
      expect(result.isWelcomeBack).toBe(false);
    });
  });

  describe('countDaysRememberedInYear (Phase 2.4)', () => {
    it('counts unique days in the target calendar year and ignores other years or duplicates', () => {
      const res = countDaysRememberedInYear(
        [
          '2025-12-31',
          '2026-01-15',
          '2026-01-15T10:00:00Z',
          '2026-05-03',
          '2026-11-22',
          'invalid-date',
        ],
        refDate,
      );
      expect(res).toEqual({
        count: 3,
        year: 2026,
        hasToday: true,
      });
    });

    it('returns 0 when no entries exist in the reference year', () => {
      const res = countDaysRememberedInYear(['2025-12-31'], refDate);
      expect(res).toEqual({ count: 0, year: 2026, hasToday: false });
    });
  });
});
