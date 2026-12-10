import Dexie, { type Table } from 'dexie';
import { outboxMiddleware, type OutboxEntry } from './outbox';
import type {
  Exercise,
  Food,
  FoodLog,
  Hydration,
  LabResult,
  Measurement,
  MealPlanDay,
  Note,
  Phase,
  Photo,
  Profile,
  ProgramDay,
  Recovery,
  RunEntry,
  Setting,
  Shake,
  SupplementDef,
  SupplementLog,
  WeightEntry,
  WorkoutSession,
} from './types';

export class ForgeDB extends Dexie {
  profile!: Table<Profile, string>;
  phases!: Table<Phase, string>;
  weights!: Table<WeightEntry, string>;
  exercises!: Table<Exercise, string>;
  programDays!: Table<ProgramDay, string>;
  sessions!: Table<WorkoutSession, string>;
  foods!: Table<Food, string>;
  mealPlan!: Table<MealPlanDay, number>;
  foodLogs!: Table<FoodLog, string>;
  shakes!: Table<Shake, string>;
  supplementDefs!: Table<SupplementDef, string>;
  supplementLogs!: Table<SupplementLog, string>;
  recovery!: Table<Recovery, string>;
  hydration!: Table<Hydration, string>;
  measurements!: Table<Measurement, string>;
  photos!: Table<Photo, string>;
  labs!: Table<LabResult, string>;
  notes!: Table<Note, string>;
  runs!: Table<RunEntry, string>;
  settings!: Table<Setting, string>;
  outbox!: Table<OutboxEntry, string>;
  syncState!: Table<{ key: string; value: unknown }, string>;

  constructor(name = 'forge') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      phases: 'id, startDate',
      weights: 'id, date',
      exercises: 'id, name',
      programDays: 'id, weekday',
      sessions: 'id, date, programDayId, endedAt',
      foods: 'id, name, favorite',
      mealPlan: 'weekday',
      foodLogs: 'id, date, slot, shakeId',
      shakes: 'id',
      supplementDefs: 'id, order',
      supplementLogs: 'id, date, supplementId, [date+supplementId]',
      recovery: 'id, date',
      hydration: 'id, date',
      measurements: 'id, date',
      photos: 'id, date',
      labs: 'id, date, marker',
      notes: 'id, date, *tags',
      runs: 'id, date',
      settings: 'key',
    });
    // v2: cloud sync bookkeeping (local-only, never exported or synced).
    this.version(2).stores({ outbox: 'key, ts', syncState: 'key' });
    this.use(outboxMiddleware(new Set<string>(TABLES)));
  }
}

export const TABLES = [
  'profile',
  'phases',
  'weights',
  'exercises',
  'programDays',
  'sessions',
  'foods',
  'mealPlan',
  'foodLogs',
  'shakes',
  'supplementDefs',
  'supplementLogs',
  'recovery',
  'hydration',
  'measurements',
  'photos',
  'labs',
  'notes',
  'runs',
  'settings',
] as const;
export type TableName = (typeof TABLES)[number];

export const db = new ForgeDB();

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
