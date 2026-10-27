import { addDays, diffDays, type DateKey } from './dates';
import { stdDev } from './trend';

export const RATE_MIN = 0.2;
export const RATE_MAX = 1.2;

export interface Projection {
  goalLb: number;
  reached: boolean;
  /** Expected date (null if already reached). */
  date: DateKey | null;
  /** Earliest plausible date (rate + 1 sd). */
  lowDate: DateKey | null;
  /** Latest plausible date (rate − 1 sd). */
  highDate: DateKey | null;
  weeks: number | null;
  /** lb/week magnitude actually used for the projection. */
  rateUsed: number;
  /** True when the user's real rate was outside 0.2–1.2 and got clamped. */
  clamped: boolean;
  /** True when the real trend is moving away from (or flat relative to) the goal. */
  stalled: boolean;
  basis: 'actual' | 'default';
}

export interface ProjectionInput {
  currentLb: number;
  goalLb: number;
  today: DateKey;
  /** The user's real 4-week rate in lb/week (signed); null if not enough data. */
  fourWeekRate: number | null;
  /** Weekly rate samples (signed) used for the confidence band. */
  rateSamples: readonly number[];
  /** Fallback rate magnitude when there is no data yet. */
  defaultRate?: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Honest projection: uses the real trend rate, clamped to the natural range (0.2–1.2 lb/wk),
 * with a ±1 sd confidence cone. Never pinned to a wished-for date.
 */
export function projectGoal(input: ProjectionInput): Projection {
  const { currentLb, goalLb, today, fourWeekRate, rateSamples } = input;
  const needed = goalLb - currentLb;
  const dir = Math.sign(needed);
  const base: Omit<Projection, 'date' | 'lowDate' | 'highDate' | 'weeks'> = {
    goalLb,
    reached: false,
    rateUsed: 0,
    clamped: false,
    stalled: false,
    basis: fourWeekRate === null ? 'default' : 'actual',
  };
  if (Math.abs(needed) < 0.1) {
    return { ...base, reached: true, date: null, lowDate: null, highDate: null, weeks: 0 };
  }
  // Rate in the direction of the goal (positive = moving toward it).
  const towardRaw = fourWeekRate === null ? (input.defaultRate ?? 0.5) : fourWeekRate * dir;
  const rate = clamp(towardRaw, RATE_MIN, RATE_MAX);
  const sdRaw = stdDev(rateSamples.map((r) => r * dir));
  const sd = sdRaw ?? Math.max(0.1, rate * 0.25);
  const fast = clamp(rate + sd, RATE_MIN, RATE_MAX);
  const slow = clamp(rate - sd, RATE_MIN, RATE_MAX);
  const dist = Math.abs(needed);
  const weeks = dist / rate;
  const toDate = (w: number) => addDays(today, Math.round(w * 7));
  return {
    ...base,
    rateUsed: rate,
    clamped: towardRaw !== rate,
    stalled: fourWeekRate !== null && towardRaw < RATE_MIN,
    weeks,
    date: toDate(weeks),
    lowDate: toDate(dist / fast),
    highDate: toDate(dist / slow),
  };
}

/** Points for a projection cone chart: expected line plus fast/slow bounds, from today to the slow date. */
export function projectionCone(
  currentLb: number,
  p: Projection,
  today: DateKey,
  stepDays = 7,
): { date: DateKey; mid: number; lo: number; hi: number }[] {
  if (p.reached || !p.highDate || !p.lowDate || !p.date) return [];
  const dir = Math.sign(p.goalLb - currentLb);
  const dist = Math.abs(p.goalLb - currentLb);
  const midDays = Math.max(1, diffDays(today, p.date));
  const lowDays = Math.max(1, diffDays(today, p.lowDate));
  const highDays = Math.max(1, diffDays(today, p.highDate));
  const cap = (v: number) => (dir > 0 ? Math.min(p.goalLb, v) : Math.max(p.goalLb, v));
  const at = (d: number, span: number) => cap(currentLb + (dir * dist * d) / span);
  const out: { date: DateKey; mid: number; lo: number; hi: number }[] = [];
  for (let d = 0; ; d += stepDays) {
    const day = Math.min(d, highDays);
    const a = at(day, lowDays);
    const b = at(day, highDays);
    out.push({ date: addDays(today, day), mid: at(day, midDays), lo: Math.min(a, b), hi: Math.max(a, b) });
    if (day >= highDays) break;
  }
  return out;
}
