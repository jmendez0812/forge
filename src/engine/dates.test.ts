import { addDays, dateKey, diffDays, minutesOfDay, rangeKeys, startOfWeek, weekday } from './dates';

const TZ = 'America/New_York';

describe('dates (local-day boundaries)', () => {
  it('11:59 PM → 12:01 AM in New York flips the day exactly at local midnight (EDT)', () => {
    // 2026-10-26 23:59 EDT = 2026-10-27 03:59Z
    expect(dateKey(new Date('2026-10-27T03:59:00Z'), TZ)).toBe('2026-10-26');
    expect(dateKey(new Date('2026-10-27T04:01:00Z'), TZ)).toBe('2026-10-27');
  });

  it('handles the same boundary in EST after DST ends (Nov 1 2026)', () => {
    // 2026-11-10 23:59 EST = 2026-11-11 04:59Z
    expect(dateKey(new Date('2026-11-11T04:59:00Z'), TZ)).toBe('2026-11-10');
    expect(dateKey(new Date('2026-11-11T05:01:00Z'), TZ)).toBe('2026-11-11');
  });

  it('is not fooled by UTC already being "tomorrow"', () => {
    // 9 PM EDT is already the next day in UTC
    expect(dateKey(new Date('2026-10-27T01:00:00Z'), TZ)).toBe('2026-10-26');
    expect(minutesOfDay(new Date('2026-10-27T01:00:00Z'), TZ)).toBe(21 * 60);
  });

  it('day arithmetic is stable across DST', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
    expect(diffDays('2026-10-26', '2027-01-03')).toBe(69);
    expect(rangeKeys('2026-10-30', '2026-11-02')).toHaveLength(4);
  });

  it('Oct 26 2026 is a Monday', () => {
    expect(weekday('2026-10-26')).toBe(1);
    expect(weekday('2026-11-01')).toBe(7);
    expect(startOfWeek('2026-10-29')).toBe('2026-10-26');
  });
});
