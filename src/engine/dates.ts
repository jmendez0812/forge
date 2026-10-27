import { format } from 'date-fns';

/** Calendar day in the user's timezone, `yyyy-MM-dd`. All day-bucketed data is keyed by this. */
export type DateKey = string;

export const DEFAULT_TZ = 'America/New_York';

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function zonedParts(d: Date, tz: string = DEFAULT_TZ): ZonedParts {
  const parts = formatter(tz).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The calendar date of instant `d` as seen in timezone `tz`. Never uses UTC day boundaries. */
export function dateKey(d: Date = new Date(), tz: string = DEFAULT_TZ): DateKey {
  const p = zonedParts(d, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Minutes since local midnight in `tz`. */
export function minutesOfDay(d: Date = new Date(), tz: string = DEFAULT_TZ): number {
  const p = zonedParts(d, tz);
  return p.hour * 60 + p.minute;
}

/** Noon UTC on that calendar date: a safe anchor for day arithmetic (no DST edge). */
export function keyToUTC(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function utcToKey(d: Date): DateKey {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = keyToUTC(key);
  d.setUTCDate(d.getUTCDate() + n);
  return utcToKey(d);
}

/** Whole days from a to b (b − a). */
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((keyToUTC(b).getTime() - keyToUTC(a).getTime()) / 86_400_000);
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function weekday(key: DateKey): number {
  const w = keyToUTC(key).getUTCDay();
  return w === 0 ? 7 : w;
}

export function startOfWeek(key: DateKey): DateKey {
  return addDays(key, 1 - weekday(key));
}

export function rangeKeys(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export function lastNDays(today: DateKey, n: number): DateKey[] {
  return rangeKeys(addDays(today, -(n - 1)), today);
}

/** Display helper: formats the calendar day with date-fns without any timezone shifting. */
export function fmtKey(key: DateKey, pattern = 'MMM d'): string {
  const [y, m, d] = key.split('-').map(Number);
  return format(new Date(y, m - 1, d), pattern);
}

export function isKey(s: string): s is DateKey {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function parseHHMM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}
