import { isMemoryDateLocked } from '../dateLimits';
import { format, subDays } from 'date-fns';

describe('dateLimits', () => {
  const refDate = new Date(2026, 10, 22); // 2026-11-22

  it('allows today', () => {
    expect(isMemoryDateLocked('2026-11-22', refDate)).toBe(false);
  });

  it('allows memory within 30 days', () => {
    // 29 days ago
    const d29 = format(subDays(refDate, 29), 'yyyy-MM-dd');
    expect(isMemoryDateLocked(d29, refDate)).toBe(false);

    // exactly 30 days ago
    const d30 = format(subDays(refDate, 30), 'yyyy-MM-dd');
    expect(isMemoryDateLocked(d30, refDate)).toBe(false);
  });

  it('locks memory older than 30 days', () => {
    // 31 days ago
    const d31 = format(subDays(refDate, 31), 'yyyy-MM-dd');
    expect(isMemoryDateLocked(d31, refDate)).toBe(true);

    // 60 days ago
    const d60 = format(subDays(refDate, 60), 'yyyy-MM-dd');
    expect(isMemoryDateLocked(d60, refDate)).toBe(true);
  });

  it('handles invalid or empty dates gracefully', () => {
    expect(isMemoryDateLocked('', refDate)).toBe(false);
    expect(isMemoryDateLocked('invalid-date', refDate)).toBe(false);
  });
});
