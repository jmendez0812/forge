import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from '@/db/db';
import { PROFILE } from '@/db/seed';
import { byShakeOrder } from '@/db/seed/nutrition';
import { DEFAULT_SETTINGS, type AppSettings } from '@/db/settings';
import { dateKey, DEFAULT_TZ, minutesOfDay, parseHHMM, type DateKey } from '@/engine/dates';
import type { Core } from '@/lib/derive';
import { useUI } from '@/store/ui';

export function useSettings(): AppSettings | undefined {
  return useLiveQuery(async () => {
    const rows = await db.settings.toArray();
    const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
    return out as unknown as AppSettings;
  });
}

export function useKV<T>(key: string, fallback: T): T {
  const v = useLiveQuery(() => db.settings.get(key), [key]);
  return v ? (v.value as T) : fallback;
}

export function useProfile() {
  return useLiveQuery(() => db.profile.get('me'));
}

function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    const onVis = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [ms]);
  return now;
}

/** Local "today" in the profile timezone (re-evaluated every 30 s and on focus). */
export function useClock(): { now: Date; tz: string; today: DateKey; nowMin: number } {
  const profile = useProfile();
  const tz = profile?.tz ?? DEFAULT_TZ;
  const now = useNow();
  const override = useUI((s) => s.dateOverride);
  const timeOverride =
    typeof location !== 'undefined' ? new URLSearchParams(location.search).get('time') : null;
  return {
    now,
    tz,
    today: override ?? dateKey(now, tz),
    nowMin: timeOverride ? parseHHMM(timeOverride) : minutesOfDay(now, tz),
  };
}

/** Whole-app snapshot used by Today / Insights / Plan. Live: re-runs when any table changes. */
export function useCore(): Core | undefined {
  const data = useLiveQuery(async () => {
    const [
      profile,
      settingsRows,
      phases,
      weights,
      sessions,
      exercises,
      programDays,
      foodLogs,
      recovery,
      suppDefs,
      suppLogs,
      hydration,
      shakes,
      mealPlan,
    ] = await Promise.all([
      db.profile.get('me'),
      db.settings.toArray(),
      db.phases.toArray(),
      db.weights.toArray(),
      db.sessions.toArray(),
      db.exercises.toArray(),
      db.programDays.toArray(),
      db.foodLogs.toArray(),
      db.recovery.toArray(),
      db.supplementDefs.orderBy('order').toArray(),
      db.supplementLogs.toArray(),
      db.hydration.toArray(),
      db.shakes.toArray(),
      db.mealPlan.toArray(),
    ]);
    const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of settingsRows) if (r.key in DEFAULT_SETTINGS) settings[r.key] = r.value;
    return {
      profile: profile ?? PROFILE,
      settings: settings as unknown as AppSettings,
      phases,
      weights: weights.sort((a, b) => (a.date < b.date ? -1 : 1)),
      sessions,
      exercises,
      programDays: programDays.sort((a, b) => a.weekday - b.weekday),
      foodLogs,
      recovery,
      suppDefs,
      suppLogs,
      hydration,
      shakes: shakes.sort(byShakeOrder),
      mealPlan,
    };
  });
  return useMemo(
    () => (data ? { ...data, exMap: new Map(data.exercises.map((e) => [e.id, e])) } : undefined),
    [data],
  );
}

export function useUnits() {
  const profile = useProfile();
  const kg = profile?.units === 'kg';
  return useMemo(
    () => ({
      unit: kg ? 'kg' : 'lb',
      /** lb → display unit (number). */
      toD: (lb: number) => (kg ? lb * 0.45359237 : lb),
      /** display unit → lb. */
      fromD: (v: number) => (kg ? v / 0.45359237 : v),
      fmt: (lb: number, digits = 1) => {
        const v = kg ? lb * 0.45359237 : lb;
        return `${Number.isInteger(v) ? v : v.toFixed(digits)} ${kg ? 'kg' : 'lb'}`;
      },
    }),
    [kg],
  );
}
