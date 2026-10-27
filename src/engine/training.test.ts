import { EXERCISES } from '@/db/seed/exercises';
import { PROGRAM } from '@/db/seed/program';
import type { Muscle } from '@/db/types';
import {
  deloadPrescription,
  lowEnergyPrescription,
  platesPerSide,
  roundLoad,
  suggestNext,
  warmupRamp,
  type SessionHistory,
} from './progression';
import { detectPR, e1rm, isStalled, muscleVolume, prTable, strengthScore } from './strength';

const sess = (date: string, weight: number, reps: number[], rpe: number | null = 8): SessionHistory => ({
  date,
  sets: reps.map((r) => ({ weightLb: weight, reps: r, rpe, isWarmup: false, completed: true })),
});
const base = { repRange: [6, 8] as const, increment: 5, equipment: 'barbell' as const, fallbackWeight: 155 };

describe('progression engine (double progression)', () => {
  it('starts from the plan weight with no history', () => {
    expect(suggestNext({ ...base, history: [] })).toMatchObject({ weight: 155, action: 'start' });
  });

  it('adds the increment when every set hits the top of the range at RPE ≤ 9', () => {
    expect(suggestNext({ ...base, history: [sess('d1', 155, [8, 8, 8, 8], 9)] })).toMatchObject({
      weight: 160,
      action: 'increase',
    });
  });

  it('does not add weight if RPE was 10', () => {
    expect(suggestNext({ ...base, history: [sess('d1', 155, [8, 8, 8, 8], 10)] }).action).toBe('hold');
  });

  it('holds and targets +1 rep mid-range', () => {
    const s = suggestNext({ ...base, history: [sess('d1', 155, [7, 7, 6, 6])] });
    expect(s).toMatchObject({ weight: 155, action: 'hold', repGoal: 8 });
  });

  it('holds after 2 sessions below the bottom, reduces 10% after 3', () => {
    const miss = (d: string) => sess(d, 200, [5, 4, 4, 4]);
    expect(suggestNext({ ...base, history: [miss('d2'), miss('d1')] }).action).toBe('hold');
    const r = suggestNext({ ...base, history: [miss('d3'), miss('d2'), miss('d1')] });
    expect(r.action).toBe('reduce');
    expect(r.weight).toBe(180);
  });

  it('uses the exercise increment (2.5 lb upper isolation)', () => {
    const s = suggestNext({
      repRange: [12, 15],
      increment: 2.5,
      equipment: 'dumbbell',
      fallbackWeight: 20,
      history: [sess('d1', 20, [15, 15, 15])],
    });
    expect(s.weight).toBe(22.5);
  });
});

describe('plate math + warm-ups', () => {
  it('rounds to achievable barbell loads', () => {
    expect(roundLoad(77.5, 'barbell')).toBe(80);
    expect(roundLoad(30, 'barbell')).toBe(45);
    expect(platesPerSide(225)).toEqual([45, 45]);
    expect(platesPerSide(185)).toEqual([45, 25]);
    expect(platesPerSide(140)).toEqual([45, 2.5]);
  });

  it('builds a 50/70/85% ramp', () => {
    const r = warmupRamp(255, 'barbell');
    expect(r.map((x) => x.weight)).toEqual([130, 180, 215]);
    expect(warmupRamp(0, 'bodyweight')).toEqual([]);
  });

  it('deload: drop a set, 60–65% load; low-energy: compounds only, 2 sets, −20%', () => {
    expect(deloadPrescription(4, 155, 'barbell')).toEqual({ sets: 3, weight: 95 });
    expect(lowEnergyPrescription(4, 255, true, 'barbell')).toEqual({ sets: 2, weight: 205 });
    expect(lowEnergyPrescription(3, 50, false, 'cable')).toBeNull();
  });
});

describe('e1RM, PRs, volume', () => {
  it('Epley', () => {
    expect(e1rm(155, 1)).toBe(155);
    expect(e1rm(150, 10)).toBe(200);
    expect(e1rm(0, 5)).toBe(0);
  });

  const hist = [
    { exerciseId: 'bench-press', weightLb: 155, reps: 8, date: '2026-10-26' },
    { exerciseId: 'bench-press', weightLb: 175, reps: 3, date: '2026-10-26' },
  ];

  it('rep-count table uses "at least N reps"', () => {
    const t = prTable(hist);
    expect(t.byReps.get(3)!.weight).toBe(175);
    expect(t.byReps.get(8)!.weight).toBe(155);
    expect(t.byReps.get(9)).toBeUndefined();
  });

  it('flags e1RM and rep PRs, not first-ever sets', () => {
    expect(detectPR({ weightLb: 160, reps: 8 }, hist).isPR).toBe(true);
    expect(detectPR({ weightLb: 155, reps: 8 }, hist).isPR).toBe(false);
    expect(detectPR({ weightLb: 135, reps: 12 }, hist)).toMatchObject({ isPR: true, kinds: ['reps'] });
    expect(detectPR({ weightLb: 300, reps: 5 }, []).isPR).toBe(false);
  });

  it('weekly sets per muscle: primary 1, secondary 0.5', () => {
    const map = new Map(EXERCISES.map((e) => [e.id, e]));
    const v = muscleVolume(
      [
        { exerciseId: 'bench-press', weightLb: 155, reps: 8 },
        { exerciseId: 'bench-press', weightLb: 155, reps: 8 },
        { exerciseId: 'bench-press', weightLb: 95, reps: 5, isWarmup: true },
      ],
      map,
    );
    expect(v.get('chest' as Muscle)).toEqual({ sets: 2, volume: 2480 });
    expect(v.get('triceps' as Muscle)!.sets).toBe(1);
  });

  it('stall detection over 3 sessions', () => {
    expect(isStalled([200, 199, 200, 200])).toBe(true);
    expect(isStalled([205, 199, 200, 200])).toBe(false);
    expect(isStalled([200, 200])).toBe(false);
  });

  it('strength score', () => {
    expect(strengthScore({ bench: 155, squat: 255, deadlift: 255 }, 140)).toBeCloseTo(4.75, 2);
  });
});

describe('seed integrity', () => {
  it('has ≥ 80 exercises and every program slot links to one', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(80);
    const ids = new Set(EXERCISES.map((e) => e.id));
    expect(ids.size).toBe(EXERCISES.length);
    for (const d of PROGRAM) for (const s of d.exerciseSlots) expect(ids.has(s.exerciseId)).toBe(true);
  });

  it('Monday is Chest + Abs, Sunday is rest', () => {
    expect(PROGRAM.find((d) => d.weekday === 1)!.name).toBe('Chest + Abs');
    expect(PROGRAM.find((d) => d.weekday === 7)!.focus).toBe('rest');
  });

  it('every swap target muscle has ≥ 2 alternatives', () => {
    for (const d of PROGRAM)
      for (const s of d.exerciseSlots) {
        const e = EXERCISES.find((x) => x.id === s.exerciseId)!;
        const alts = EXERCISES.filter(
          (x) => x.id !== e.id && x.primaryMuscles.some((m) => e.primaryMuscles.includes(m)),
        );
        expect(alts.length).toBeGreaterThanOrEqual(2);
      }
  });
});
