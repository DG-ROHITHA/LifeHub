import type { HabitRecord } from '../../core/db/lifehubDb';

/**
 * Formats a Date into a LOCAL calendar key (`YYYY-MM-DD`).
 * Using local date parts avoids timezone off-by-one bugs from `toISOString()`.
 */
export function toDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a `YYYY-MM-DD` key into a local midnight Date object.
 */
export function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Returns a new `YYYY-MM-DD` key shifted by `deltaDays`.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return toDateKey(date);
}

/**
 * Checks whether a habit is scheduled for the given calendar day.
 */
export function isScheduledForDate(
  frequency: HabitRecord['frequency'],
  dateKey: string,
): boolean {
  const day = parseDateKey(dateKey).getDay(); // 0 = Sun, 6 = Sat
  const isWeekend = day === 0 || day === 6;

  if (frequency === 'weekdays') return !isWeekend;
  if (frequency === 'weekends') return isWeekend;
  return true;
}

/**
 * Computes the current consecutive streak for a habit based on completed date keys.
 * - If today is scheduled and not done yet, we still count back from yesterday so the
 *   user's streak doesn't appear broken first thing in the morning.
 * - Unscheduled days (e.g., weekends for a weekday habit) are skipped without breaking the streak.
 */
export function computeCurrentStreak(
  frequency: HabitRecord['frequency'],
  completedDates: ReadonlySet<string>,
  todayKey: string = toDateKey(),
): number {
  let streak = 0;
  let cursor = todayKey;

  // Allow today to remain uncompleted without resetting the streak
  if (!completedDates.has(cursor)) {
    cursor = shiftDateKey(cursor, -1);
  }

  // Cap loop to 3650 days (10 years) as a safety guard
  for (let i = 0; i < 3650; i += 1) {
    if (!isScheduledForDate(frequency, cursor)) {
      if (completedDates.has(cursor)) {
        streak += 1;
      }
      cursor = shiftDateKey(cursor, -1);
      continue;
    }

    if (completedDates.has(cursor)) {
      streak += 1;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  return streak;
}

export interface RecentDay {
  dateKey: string;
  shortLabel: string;
  dayNumber: number;
  isToday: boolean;
}

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Returns the last 7 local calendar days ending with `todayKey`.
 */
export function getLast7Days(todayKey: string = toDateKey()): RecentDay[] {
  const days: RecentDay[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const key = shiftDateKey(todayKey, offset);
    const date = parseDateKey(key);
    days.push({
      dateKey: key,
      shortLabel: WEEKDAY_SHORT[date.getDay()],
      dayNumber: date.getDate(),
      isToday: offset === 0,
    });
  }
  return days;
}

export function getTargetPerWeek(frequency: HabitRecord['frequency']): number {
  if (frequency === 'weekdays') return 5;
  if (frequency === 'weekends') return 2;
  return 7;
}
