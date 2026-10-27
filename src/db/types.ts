import { z } from 'zod';

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = z.tuple([z.number(), z.number()]);

export const MUSCLES = [
  'chest',
  'front-delts',
  'side-delts',
  'rear-delts',
  'biceps',
  'triceps',
  'forearms',
  'lats',
  'upper-back',
  'traps',
  'lower-back',
  'abs',
  'obliques',
  'glutes',
  'quads',
  'hamstrings',
  'calves',
  'adductors',
  'cardio',
] as const;
export const muscleSchema = z.enum(MUSCLES);
export type Muscle = z.infer<typeof muscleSchema>;

export const profileSchema = z.object({
  id: z.literal('me'),
  name: z.string(),
  dob: dateKey,
  sex: z.enum(['male', 'female']),
  heightIn: z.number(),
  units: z.enum(['lb', 'kg']),
  tz: z.string(),
  startDate: dateKey,
  goalWeights: z.object({ happy: z.number(), stretch: z.number(), final: z.number() }),
  niceToHaveDate: dateKey,
});
export type Profile = z.infer<typeof profileSchema>;

export const PHASE_TYPES = ['rebuild', 'bulk', 'cut', 'maintain', 'deload'] as const;
export const phaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  block: z.number(),
  order: z.number(),
  type: z.enum(PHASE_TYPES),
  startDate: dateKey,
  endDate: dateKey.nullable(),
  kcalTarget: z.number(),
  proteinG: z.number(),
  carbsG: z.number(),
  fatG: z.number(),
  weeklyGainTargetLb: range,
  weightGoalLb: range.nullable(),
  cardioPerWeek: z.number().optional(),
  kcalAdjust: z.number().optional(),
  notes: z.string(),
});
export type Phase = z.infer<typeof phaseSchema>;
export type PhaseType = Phase['type'];

export const weightSchema = z.object({
  id: z.string(),
  date: dateKey,
  lb: z.number(),
  source: z.literal('manual'),
  note: z.string().optional(),
});
export type WeightEntry = z.infer<typeof weightSchema>;

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
  'ezbar',
  'kettlebell',
  'band',
  'cardio',
] as const;
export const exerciseSchema = z.object({
  id: z.string(),
  name: z.string(),
  primaryMuscles: z.array(muscleSchema),
  secondary: z.array(muscleSchema),
  equipment: z.enum(EQUIPMENT),
  isCompound: z.boolean(),
  cues: z.array(z.string()),
  defaultRepRange: range,
  increment: z.number(),
  unit: z.enum(['reps', 'sec', 'min']),
  custom: z.boolean().optional(),
});
export type Exercise = z.infer<typeof exerciseSchema>;
export type Equipment = Exercise['equipment'];

export const slotSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  sets: z.number(),
  repRange: range,
  restSec: z.number(),
  order: z.number(),
  startWeight: z.number(),
  supersetGroup: z.string().optional(),
  perSide: z.boolean().optional(),
});
export type ExerciseSlot = z.infer<typeof slotSchema>;

export const programDaySchema = z.object({
  id: z.string(),
  weekday: z.number().min(1).max(7),
  name: z.string(),
  short: z.string(),
  focus: z.enum(['train', 'cardio', 'rest']),
  color: z.string(),
  exerciseSlots: z.array(slotSchema),
  notes: z.string().optional(),
});
export type ProgramDay = z.infer<typeof programDaySchema>;

export const setLogSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  setIndex: z.number(),
  weightLb: z.number(),
  reps: z.number(),
  rpe: z.number().nullable(),
  isWarmup: z.boolean(),
  completed: z.boolean(),
  isPR: z.boolean(),
});
export type SetLog = z.infer<typeof setLogSchema>;

export const sessionSchema = z.object({
  id: z.string(),
  date: dateKey,
  programDayId: z.string(),
  startedAt: z.number(),
  endedAt: z.number().nullable(),
  lowEnergy: z.boolean(),
  deload: z.boolean(),
  rating: z.number().nullable(),
  notes: z.string(),
  sets: z.array(setLogSchema),
  /** Exercise ids in the order shown in the runner (supports swaps). */
  exerciseOrder: z.array(z.string()),
  /** exerciseId → program slot id (keeps rep range / rest after a swap). */
  slotOf: z.record(z.string(), z.string()),
});
export type WorkoutSession = z.infer<typeof sessionSchema>;

export const SLOT_NAMES = ['breakfast', 'shake', 'lunch', 'pre', 'post', 'dinner', 'night'] as const;
export const slotNameSchema = z.enum(SLOT_NAMES);
export type SlotName = z.infer<typeof slotNameSchema>;

const macro = { kcal: z.number(), p: z.number(), c: z.number(), f: z.number() };
export type Macros = { kcal: number; p: number; c: number; f: number };

export const foodSchema = z.object({
  id: z.string(),
  name: z.string(),
  ...macro,
  serving: z.string(),
  favorite: z.boolean(),
});
export type Food = z.infer<typeof foodSchema>;

export const planSlotSchema = z.object({
  slot: slotNameSchema,
  name: z.string(),
  items: z.array(z.string()),
  ...macro,
  core: z.boolean(),
});
export type PlanSlot = z.infer<typeof planSlotSchema>;
export const mealPlanDaySchema = z.object({ weekday: z.number(), slots: z.array(planSlotSchema) });
export type MealPlanDay = z.infer<typeof mealPlanDaySchema>;

export const foodLogSchema = z.object({
  id: z.string(),
  date: dateKey,
  slot: slotNameSchema,
  name: z.string(),
  ...macro,
  source: z.enum(['plan', 'shake', 'manual']),
  shakeId: z.string().optional(),
  loggedAt: z.number(),
});
export type FoodLog = z.infer<typeof foodLogSchema>;

export const shakeSchema = z.object({
  id: z.string(),
  name: z.string(),
  ingredients: z.array(z.string()),
  ...macro,
  giFriendly: z.boolean(),
  needsBlender: z.boolean(),
  note: z.string(),
  lean: z.boolean(),
});
export type Shake = z.infer<typeof shakeSchema>;

export const supplementDefSchema = z.object({
  id: z.string(),
  name: z.string(),
  dose: z.string(),
  timing: z.enum(['am', 'pre', 'post', 'pm', 'night', 'anytime']),
  notes: z.string(),
  order: z.number(),
  active: z.boolean(),
});
export type SupplementDef = z.infer<typeof supplementDefSchema>;
export type SupplementTiming = SupplementDef['timing'];

export const supplementLogSchema = z.object({
  id: z.string(),
  date: dateKey,
  supplementId: z.string(),
  takenAt: z.number(),
});
export type SupplementLog = z.infer<typeof supplementLogSchema>;

export const recoverySchema = z.object({
  id: z.string(),
  date: dateKey,
  sleepH: z.number().nullable(),
  sleepQ: z.number().nullable(),
  energy: z.number().nullable(),
  soreness: z.number().nullable(),
  stress: z.number().nullable(),
  coldPlunge: z.boolean(),
  foamRoll: z.boolean(),
  stretch: z.boolean(),
  walk: z.boolean(),
  windDown: z.boolean().optional(),
  fever: z.boolean().optional(),
  vomiting: z.boolean().optional(),
  abdominalPain: z.boolean().optional(),
  notes: z.string(),
});
export type Recovery = z.infer<typeof recoverySchema>;

export const hydrationSchema = z.object({ id: z.string(), date: dateKey, oz: z.number() });
export type Hydration = z.infer<typeof hydrationSchema>;

export const measurementSchema = z.object({
  id: z.string(),
  date: dateKey,
  waistIn: z.number().optional(),
  navelWaistIn: z.number().optional(),
  chestIn: z.number().optional(),
  armIn: z.number().optional(),
  thighIn: z.number().optional(),
  neckIn: z.number().optional(),
  bodyFatPct: z.number().optional(),
});
export type Measurement = z.infer<typeof measurementSchema>;

export const photoMetaSchema = z.object({
  id: z.string(),
  date: dateKey,
  angle: z.enum(['front', 'side', 'back']),
});
export type Photo = z.infer<typeof photoMetaSchema> & { blob: Blob };
export type PhotoAngle = Photo['angle'];

export const labSchema = z.object({
  id: z.string(),
  date: dateKey,
  panel: z.string(),
  marker: z.string(),
  value: z.number(),
  unit: z.string(),
  refLow: z.number().nullable(),
  refHigh: z.number().nullable(),
  flag: z.enum(['', 'H', 'L']),
  fasting: z.boolean(),
  annotation: z.string().optional(),
});
export type LabResult = z.infer<typeof labSchema>;

export const noteSchema = z.object({
  id: z.string(),
  date: dateKey,
  text: z.string(),
  tags: z.array(z.string()),
  done: z.boolean().optional(),
});
export type Note = z.infer<typeof noteSchema>;

export const runSchema = z.object({
  id: z.string(),
  date: dateKey,
  distanceMi: z.number(),
  durationSec: z.number(),
  rpe: z.number(),
  notes: z.string(),
});
export type RunEntry = z.infer<typeof runSchema>;

export const settingSchema = z.object({ key: z.string(), value: z.unknown() });
export type Setting = z.infer<typeof settingSchema>;
