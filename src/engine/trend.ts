import { addDays, diffDays, type DateKey } from './dates';

export interface WeightPoint {
  date: DateKey;
  lb: number;
}
export interface TrendPoint extends WeightPoint {
  trend: number;
}

/** Collapses multiple weigh-ins on the same day into their mean, sorted by date. */
export function dailyAverages(entries: readonly WeightPoint[]): WeightPoint[] {
  const byDay = new Map<DateKey, number[]>();
  for (const e of entries) {
    const arr = byDay.get(e.date) ?? [];
    arr.push(e.lb);
    byDay.set(e.date, arr);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, lbs]) => ({ date, lb: lbs.reduce((s, x) => s + x, 0) / lbs.length }));
}

/** Exponentially weighted moving average (α = 0.1 smooths daily water swings). */
export function emaTrend(entries: readonly WeightPoint[], alpha = 0.1): TrendPoint[] {
  const days = dailyAverages(entries);
  const out: TrendPoint[] = [];
  let t: number | null = null;
  for (const d of days) {
    t = t === null ? d.lb : t + alpha * (d.lb - t);
    out.push({ ...d, trend: t });
  }
  return out;
}

/** Least-squares slope of y over x. Returns null when fewer than two distinct x values. */
export function lsSlope(points: readonly { x: number; y: number }[]): number | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  return den === 0 ? null : num / den;
}

/** Weekly rate (lb/week) = slope of the trend line over the `windowDays` ending at `asOf`. */
export function weeklyRate(trend: readonly TrendPoint[], asOf: DateKey, windowDays = 14): number | null {
  const from = addDays(asOf, -(windowDays - 1));
  const pts = trend
    .filter((p) => p.date >= from && p.date <= asOf)
    .map((p) => ({ x: diffDays(from, p.date), y: p.trend }));
  if (pts.length < 2) return null;
  const s = lsSlope(pts);
  return s === null ? null : s * 7;
}

/** Week-by-week rates for the last `weeks` weeks (newest first). Used for spread / confidence. */
export function weeklyRateSamples(trend: readonly TrendPoint[], asOf: DateKey, weeks = 4): number[] {
  const out: number[] = [];
  for (let i = 0; i < weeks; i++) {
    const end = addDays(asOf, -7 * i);
    const r = weeklyRate(trend, end, 8);
    if (r !== null) out.push(r);
  }
  return out;
}

export function latestTrend(trend: readonly TrendPoint[]): number | null {
  return trend.length ? trend[trend.length - 1].trend : null;
}

/** Trend value as of a given day (last point on/before it). */
export function trendAt(trend: readonly TrendPoint[], date: DateKey): number | null {
  let v: number | null = null;
  for (const p of trend) {
    if (p.date > date) break;
    v = p.trend;
  }
  return v;
}

export function mean(xs: readonly number[]): number | null {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
}

export function stdDev(xs: readonly number[]): number | null {
  const m = mean(xs);
  if (m === null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}
