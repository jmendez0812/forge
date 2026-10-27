import type { ForgeDB } from '../db';
import { TABLES } from '../db';
import { DEFAULT_SETTINGS } from '../settings';
import type { Profile } from '../types';
import { EXERCISES } from './exercises';
import { LABS, PHYSICIAN_NOTES } from './health';
import { MEAL_PLAN, SHAKES, SUPPLEMENTS, seedFoods } from './nutrition';
import { PHASES } from './phases';
import { PROGRAM } from './program';

export const SEED_VERSION = 1;

export const PROFILE: Profile = {
  id: 'me',
  name: 'Juan',
  dob: '2001-08-12',
  sex: 'male',
  heightIn: 70,
  units: 'lb',
  tz: 'America/New_York',
  startDate: '2026-10-26',
  goalWeights: { happy: 148, final: 160, stretch: 168 },
  niceToHaveDate: '2026-12-31',
};

/** Versioned migrations: each step brings seed data from version n-1 to n without touching logs. */
const MIGRATIONS: Record<number, (db: ForgeDB) => Promise<void>> = {
  1: async (db) => {
    await db.profile.put(PROFILE);
    await db.phases.bulkPut(PHASES);
    await db.exercises.bulkPut(EXERCISES);
    await db.programDays.bulkPut(PROGRAM);
    await db.mealPlan.bulkPut(MEAL_PLAN);
    await db.shakes.bulkPut(SHAKES);
    await db.foods.bulkPut(seedFoods());
    await db.supplementDefs.bulkPut(SUPPLEMENTS);
    await db.labs.bulkPut(LABS);
    await db.notes.bulkPut(PHYSICIAN_NOTES);
    const rows = Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value }));
    await db.settings.bulkPut(rows);
  },
};

export async function seedIfNeeded(db: ForgeDB): Promise<number> {
  const row = await db.settings.get('seedVersion');
  let v = typeof row?.value === 'number' ? row.value : 0;
  while (v < SEED_VERSION) {
    const next = v + 1;
    await db.transaction('rw', db.tables, async () => {
      await MIGRATIONS[next](db);
      await db.settings.put({ key: 'seedVersion', value: next });
    });
    v = next;
  }
  return v;
}

/** Wipes everything (including logs and photos) and re-seeds. */
export async function resetAll(db: ForgeDB): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
  await seedIfNeeded(db);
}
