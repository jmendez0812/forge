import type { DateKey } from '@/engine/dates';
import { BIG_SHAKE_KCAL } from './seed/nutrition';
import { db, uid } from './db';
import type { AppSettings, SettingKey } from './settings';
import type {
  FoodLog,
  LabResult,
  Macros,
  Measurement,
  Note,
  Phase,
  PhotoAngle,
  Recovery,
  RunEntry,
  SetLog,
  Shake,
  SlotName,
  WorkoutSession,
} from './types';

export async function setSetting<K extends SettingKey>(key: K, value: AppSettings[K]): Promise<void> {
  await db.settings.put({ key, value });
}

/** Free-form key/value (grocery ticks, fired reminders, etc.). */
export async function setKV(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}
export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row ? (row.value as T) : fallback;
}

export async function logWeight(date: DateKey, lb: number, note?: string): Promise<void> {
  await db.weights.add({ id: uid(), date, lb: Math.round(lb * 10) / 10, source: 'manual', note });
}

export async function deleteWeight(id: string): Promise<void> {
  await db.weights.delete(id);
}

export async function logFood(
  entry: {
    date: DateKey;
    slot: SlotName;
    name: string;
    source: FoodLog['source'];
    shakeId?: string;
  } & Macros,
): Promise<string> {
  const id = uid();
  await db.foodLogs.add({ id, loggedAt: Date.now(), ...entry });
  return id;
}

export async function deleteFood(id: string): Promise<void> {
  await db.foodLogs.delete(id);
}

/** Logs a shake. Returns true when it's the second+ big shake today (GI warning — warn, don't block). */
export async function logShake(shake: Shake, date: DateKey, servings = 1): Promise<{ giWarning: boolean }> {
  const kcal = Math.round(shake.kcal * servings);
  const today = await db.foodLogs.where('date').equals(date).toArray();
  const bigAlready = today.some(
    (l) => (l.source === 'shake' || l.slot === 'shake') && l.kcal >= BIG_SHAKE_KCAL,
  );
  await logFood({
    date,
    slot: 'shake',
    name: `${shake.name} shake${servings !== 1 ? ` ×${servings}` : ''}`,
    source: 'shake',
    shakeId: shake.id,
    kcal,
    p: Math.round(shake.p * servings),
    c: Math.round(shake.c * servings),
    f: Math.round(shake.f * servings),
  });
  return { giWarning: bigAlready && kcal >= BIG_SHAKE_KCAL };
}

export async function toggleSupplement(date: DateKey, supplementId: string): Promise<boolean> {
  const existing = await db.supplementLogs.where('[date+supplementId]').equals([date, supplementId]).first();
  if (existing) {
    await db.supplementLogs.delete(existing.id);
    return false;
  }
  await db.supplementLogs.add({ id: uid(), date, supplementId, takenAt: Date.now() });
  return true;
}

export const emptyRecovery = (date: DateKey): Recovery => ({
  id: date,
  date,
  sleepH: null,
  sleepQ: null,
  energy: null,
  soreness: null,
  stress: null,
  coldPlunge: false,
  foamRoll: false,
  stretch: false,
  walk: false,
  windDown: false,
  notes: '',
});

export async function upsertRecovery(date: DateKey, patch: Partial<Recovery>): Promise<void> {
  const cur = (await db.recovery.get(date)) ?? emptyRecovery(date);
  await db.recovery.put({ ...cur, ...patch, id: date, date });
}

export async function addWater(date: DateKey, oz: number): Promise<void> {
  const cur = await db.hydration.get(date);
  await db.hydration.put({ id: date, date, oz: Math.max(0, (cur?.oz ?? 0) + oz) });
}

// ── Workouts ──────────────────────────────────────────────────────────────

export async function saveSession(s: WorkoutSession): Promise<void> {
  await db.sessions.put(s);
}

export async function updateSet(sessionId: string, setId: string, patch: Partial<SetLog>): Promise<void> {
  await db.sessions
    .where('id')
    .equals(sessionId)
    .modify((s) => {
      const i = s.sets.findIndex((x) => x.id === setId);
      if (i >= 0) s.sets[i] = { ...s.sets[i], ...patch };
    });
}

export async function finishSession(id: string, rating: number | null, notes: string): Promise<void> {
  await db.sessions.update(id, { endedAt: Date.now(), rating, notes });
}

export async function discardSession(id: string): Promise<void> {
  await db.sessions.delete(id);
}

// ── Body / health ──────────────────────────────────────────────────────────

export async function saveMeasurement(m: Omit<Measurement, 'id'>): Promise<void> {
  await db.measurements.add({ id: uid(), ...m });
}

export async function addPhoto(date: DateKey, angle: PhotoAngle, blob: Blob): Promise<void> {
  await db.photos.add({ id: uid(), date, angle, blob });
}

export async function addLab(l: Omit<LabResult, 'id'>): Promise<void> {
  await db.labs.add({ id: uid(), ...l });
}

export async function addNote(n: Omit<Note, 'id'>): Promise<void> {
  await db.notes.add({ id: uid(), ...n });
}

export async function addRun(r: Omit<RunEntry, 'id'>): Promise<void> {
  await db.runs.add({ id: uid(), ...r });
}

// ── Phases ──────────────────────────────────────────────────────────────────

export async function savePhases(phases: Phase[]): Promise<void> {
  await db.phases.bulkPut(phases);
}
