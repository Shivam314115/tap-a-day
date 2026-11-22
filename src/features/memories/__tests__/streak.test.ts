import { calculateStreak } from '../streak';

describe('calculateStreak', () => {
  const refDate = new Date('2026-11-22T10:00:00Z');

  it('handles empty dates gracefully', () => {
    const result = calculateStreak([], refDate);
    expect(result).toEqual({ current: 0, longest: 0, hasToday: false });
  });

  it('recognizes today memory', () => {
    const result = calculateStreak(['2026-11-22'], refDate);
    expect(result).toEqual({ current: 1, longest: 1, hasToday: true });
  });

  it('keeps streak alive if yesterday is recorded but today not yet', () => {
    const result = calculateStreak(['2026-11-21'], refDate);
    expect(result).toEqual({ current: 1, longest: 1, hasToday: false });
  });

  it('accumulates consecutive days ending today', () => {
    const dates = ['2026-11-20', '2026-11-21', '2026-11-22'];
    const result = calculateStreak(dates, refDate);
    expect(result).toEqual({ current: 3, longest: 3, hasToday: true });
  });

  it('accumulates consecutive days ending yesterday', () => {
    const dates = ['2026-11-19', '2026-11-20', '2026-11-21'];
    const result = calculateStreak(dates, refDate);
    expect(result).toEqual({ current: 3, longest: 3, hasToday: false });
  });

  it('resets current streak to 0 on a gap while preserving longest', () => {
    // Gap: last memory was 2026-11-15 (a week ago)
    const dates = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];
    const result = calculateStreak(dates, refDate);
    expect(result).toEqual({ current: 0, longest: 4, hasToday: false });
  });
});
