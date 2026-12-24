import { describe, expect, it } from 'vitest';
import {
  computeCurrentStreak,
  getLast7Days,
  isScheduledForDate,
  shiftDateKey,
  toDateKey,
} from './habitUtils';

describe('habitUtils', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(shiftDateKey('2026-12-24', -1)).toBe('2026-12-23');
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('respects daily, weekdays, and weekends schedules', () => {
    // 2026-12-25 is Friday; 2026-12-26 is Saturday; 2026-12-27 is Sunday
    expect(isScheduledForDate('daily', '2026-12-26')).toBe(true);
    expect(isScheduledForDate('weekdays', '2026-12-25')).toBe(true);
    expect(isScheduledForDate('weekdays', '2026-12-26')).toBe(false);
    expect(isScheduledForDate('weekends', '2026-12-26')).toBe(true);
    expect(isScheduledForDate('weekends', '2026-12-25')).toBe(false);
  });

  it('computes daily streaks accurately even if today is not yet checked off', () => {
    const today = '2026-12-24';
    const doneWithToday = new Set(['2026-12-22', '2026-12-23', '2026-12-24']);
    expect(computeCurrentStreak('daily', doneWithToday, today)).toBe(3);

    const doneYesterdayOnly = new Set(['2026-12-22', '2026-12-23']);
    expect(computeCurrentStreak('daily', doneYesterdayOnly, today)).toBe(2);

    const brokenStreak = new Set(['2026-12-21']);
    expect(computeCurrentStreak('daily', brokenStreak, today)).toBe(0);
  });

  it('skips weekend days when calculating weekday-only streaks', () => {
    // Monday 2026-12-28 with previous Friday 2026-12-25 completed
    const dates = new Set(['2026-12-24', '2026-12-25', '2026-12-28']);
    expect(computeCurrentStreak('weekdays', dates, '2026-12-28')).toBe(3);
  });

  it('returns 7 consecutive days ending on today', () => {
    const days = getLast7Days('2026-12-24');
    expect(days).toHaveLength(7);
    expect(days[0].dateKey).toBe('2026-12-18');
    expect(days[6].dateKey).toBe('2026-12-24');
    expect(days[6].isToday).toBe(true);
  });
});
