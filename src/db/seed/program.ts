import type { ExerciseSlot, ProgramDay } from '../types';

type S = [
  exerciseId: string,
  sets: number,
  min: number,
  max: number,
  startWeight: number,
  extra?: Partial<ExerciseSlot>,
];

const COMPOUND_REST = 150;
const ISO_REST = 75;
const COMPOUNDS = new Set([
  'bench-press',
  'incline-db-press',
  'weighted-dip',
  'deadlift',
  'weighted-pull-up',
  'pendlay-row',
  'back-squat',
  'romanian-deadlift',
  'leg-press',
  'walking-db-lunge',
  'overhead-press',
  'close-grip-bench',
]);

function day(
  id: string,
  weekday: number,
  name: string,
  short: string,
  focus: ProgramDay['focus'],
  color: string,
  slots: S[],
  notes?: string,
): ProgramDay {
  return {
    id,
    weekday,
    name,
    short,
    focus,
    color,
    notes,
    exerciseSlots: slots.map(([exerciseId, sets, min, max, startWeight, extra], i) => ({
      id: `${id}-${i + 1}`,
      exerciseId,
      sets,
      repRange: [min, max],
      restSec: COMPOUNDS.has(exerciseId) ? COMPOUND_REST : ISO_REST,
      order: i,
      startWeight,
      ...extra,
    })),
  };
}

export const PROGRAM: ProgramDay[] = [
  day('mon', 1, 'Chest + Abs', 'Chest', 'train', '#ff4f7b', [
    ['bench-press', 4, 6, 8, 155],
    ['incline-db-press', 4, 8, 10, 55],
    ['cable-fly-low-high', 3, 12, 15, 50],
    ['weighted-dip', 3, 8, 10, 0],
    ['hanging-leg-raise', 3, 12, 15, 0, { supersetGroup: 'A' }],
    ['weighted-cable-crunch', 3, 15, 20, 60, { supersetGroup: 'A' }],
  ]),
  day('tue', 2, 'Back', 'Back', 'train', '#7f77dd', [
    ['deadlift', 4, 4, 6, 255],
    ['weighted-pull-up', 4, 6, 8, 0],
    ['pendlay-row', 4, 8, 10, 135],
    ['seated-cable-row', 3, 10, 12, 120],
    ['straight-arm-pulldown', 3, 12, 15, 60],
    ['face-pull', 3, 15, 20, 40],
  ]),
  day('wed', 3, 'Legs', 'Legs', 'train', '#00d4ff', [
    ['back-squat', 4, 5, 7, 255],
    ['romanian-deadlift', 4, 8, 10, 185],
    ['leg-press', 3, 10, 12, 360],
    ['walking-db-lunge', 3, 12, 12, 40, { perSide: true }],
    ['leg-curl', 3, 10, 12, 80],
    ['standing-calf-raise', 4, 15, 20, 180],
  ]),
  day('thu', 4, 'Shoulders + Abs', 'Delts', 'train', '#f0a030', [
    ['overhead-press', 4, 6, 8, 115],
    ['db-lateral-raise', 4, 12, 15, 20],
    ['cable-lateral-raise', 3, 12, 15, 15],
    ['rear-delt-fly', 4, 12, 15, 20],
    ['ab-wheel', 3, 10, 12, 0, { supersetGroup: 'A' }],
    ['side-plank', 3, 45, 60, 0, { perSide: true, supersetGroup: 'A' }],
  ]),
  day('fri', 5, 'Arms', 'Arms', 'train', '#39c77a', [
    ['ez-bar-curl', 4, 8, 10, 75],
    ['close-grip-bench', 4, 8, 10, 115],
    ['incline-db-curl', 3, 10, 12, 30, { supersetGroup: 'A' }],
    ['overhead-db-triceps-ext', 3, 10, 12, 65, { supersetGroup: 'A' }],
    ['hammer-curl', 3, 10, 12, 35, { supersetGroup: 'B' }],
    ['rope-pushdown', 3, 12, 15, 55, { supersetGroup: 'B' }],
    ['cable-rope-curl', 3, 12, 15, 40],
  ]),
  day('sat', 6, 'Cardio + Core', 'Core', 'cardio', '#4d8dff', [
    ['incline-treadmill-walk', 1, 25, 30, 0],
    ['hanging-leg-raise', 4, 15, 15, 0],
    ['weighted-cable-crunch', 4, 20, 20, 60],
    ['ab-wheel', 3, 12, 12, 0],
    ['russian-twist', 3, 25, 25, 0, { perSide: true }],
    ['dragon-flag-negative', 3, 6, 8, 0],
    ['weighted-plank', 3, 60, 60, 0],
  ]),
  day(
    'sun',
    7,
    'Rest',
    'Rest',
    'rest',
    '#6c6c85',
    [],
    '15–20 min walk · foam roll · 15 min stretch · meal prep · 8–9 h sleep',
  ),
];

export const AB_PROGRESSION_NOTE =
  'Abs: bodyweight in weeks 1–3, then add load every 2 weeks. Keep loaded abs through the cut.';
