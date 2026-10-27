import { addDays, weekday, type DateKey } from './dates';

/** Consecutive days with a shake, ending today (or yesterday if today isn't logged yet). */
export function shakeStreak(shakeDays: ReadonlySet<DateKey>, today: DateKey): number {
  let d = shakeDays.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (shakeDays.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/**
 * Consecutive scheduled training days completed. Rest weekdays neither count nor break it.
 * Today only counts once done; an unfinished today doesn't break the streak.
 */
export function trainingStreak(
  doneDays: ReadonlySet<DateKey>,
  today: DateKey,
  restWeekdays: readonly number[],
): number {
  if (!doneDays.size) return 0;
  const earliest = [...doneDays].sort()[0];
  let d = doneDays.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (d >= earliest) {
    if (doneDays.has(d)) n++;
    else if (!restWeekdays.includes(weekday(d))) break;
    d = addDays(d, -1);
  }
  return n;
}

export interface DayAdherence {
  /** null on rest days (excluded from the mean). */
  workoutDone: boolean | null;
  kcalOk: boolean;
  proteinOk: boolean;
  supplementsOk: boolean;
}

/** Per-day score = mean of applicable checks; overall = mean of days (0–1). */
export function adherenceScore(days: readonly DayAdherence[]): number {
  if (!days.length) return 0;
  const perDay = days.map((d) => {
    const parts = [d.kcalOk, d.proteinOk, d.supplementsOk];
    if (d.workoutDone !== null) parts.push(d.workoutDone);
    return parts.filter(Boolean).length / parts.length;
  });
  return perDay.reduce((s, x) => s + x, 0) / perDay.length;
}

export function dayAdherence(d: DayAdherence): number {
  return adherenceScore([d]);
}

export const STREAK_MILESTONES = [7, 14, 30, 60, 100] as const;
