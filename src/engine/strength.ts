import type { Muscle } from '@/db/types';

/** Epley estimated 1RM. A single is its own 1RM. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

export interface HistSet {
  exerciseId: string;
  weightLb: number;
  reps: number;
  date: string;
  isWarmup?: boolean;
}

export interface PRRecord {
  weight: number;
  reps: number;
  date: string;
  e1rm: number;
}

export const PR_REPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Best weight lifted for at least N reps, for N = 1…12, plus the best e1RM. */
export function prTable(sets: readonly HistSet[]): {
  byReps: Map<number, PRRecord>;
  bestE1rm: PRRecord | null;
} {
  const byReps = new Map<number, PRRecord>();
  let bestE1rm: PRRecord | null = null;
  for (const s of sets) {
    if (s.isWarmup || s.weightLb <= 0 || s.reps <= 0) continue;
    const rec: PRRecord = { weight: s.weightLb, reps: s.reps, date: s.date, e1rm: e1rm(s.weightLb, s.reps) };
    if (!bestE1rm || rec.e1rm > bestE1rm.e1rm) bestE1rm = rec;
    for (const n of PR_REPS) {
      if (s.reps < n) break;
      const cur = byReps.get(n);
      if (!cur || s.weightLb > cur.weight) byReps.set(n, rec);
    }
  }
  return { byReps, bestE1rm };
}

export interface PRCheck {
  isPR: boolean;
  kinds: ('e1rm' | 'reps')[];
  label: string;
}

/**
 * PR if the set beats the prior best e1RM, or lifts more weight than ever for ≥ that many reps (1–12).
 * Needs prior history: a first-ever session sets baselines, not PRs.
 */
export function detectPR(candidate: { weightLb: number; reps: number }, prior: readonly HistSet[]): PRCheck {
  const none: PRCheck = { isPR: false, kinds: [], label: '' };
  const valid = prior.filter((s) => !s.isWarmup && s.weightLb > 0 && s.reps > 0);
  if (!valid.length || candidate.weightLb <= 0 || candidate.reps <= 0) return none;
  const { byReps, bestE1rm } = prTable(valid);
  const kinds: PRCheck['kinds'] = [];
  const est = e1rm(candidate.weightLb, candidate.reps);
  if (bestE1rm && est > bestE1rm.e1rm + 0.01) kinds.push('e1rm');
  if (candidate.reps <= 12) {
    const prev = byReps.get(candidate.reps);
    if (!prev || candidate.weightLb > prev.weight) kinds.push('reps');
  }
  if (!kinds.length) return none;
  return {
    isPR: true,
    kinds,
    label: kinds.includes('e1rm') ? `e1RM ${Math.round(est)} lb` : `${candidate.reps}-rep best`,
  };
}

export interface MuscleLoad {
  sets: number;
  volume: number;
}

/** Hard sets and tonnage per muscle. Primary muscles count 1 set, secondary 0.5. */
export function muscleVolume(
  sets: readonly { exerciseId: string; weightLb: number; reps: number; isWarmup?: boolean }[],
  exercises: ReadonlyMap<string, { primaryMuscles: readonly Muscle[]; secondary: readonly Muscle[] }>,
): Map<Muscle, MuscleLoad> {
  const out = new Map<Muscle, MuscleLoad>();
  const add = (m: Muscle, sets: number, vol: number) => {
    const cur = out.get(m) ?? { sets: 0, volume: 0 };
    out.set(m, { sets: cur.sets + sets, volume: cur.volume + vol });
  };
  for (const s of sets) {
    if (s.isWarmup) continue;
    const ex = exercises.get(s.exerciseId);
    if (!ex) continue;
    const vol = s.weightLb * s.reps;
    for (const m of ex.primaryMuscles) add(m, 1, vol);
    for (const m of ex.secondary) add(m, 0.5, vol * 0.5);
  }
  return out;
}

export const WEEKLY_SET_TARGET: readonly [number, number] = [14, 22];

/** Stalled = the best e1RM of the last 3 sessions hasn't beaten the session before them. Newest first. */
export function isStalled(sessionBests: readonly number[]): boolean {
  if (sessionBests.length < 4) return false;
  const recent = Math.max(...sessionBests.slice(0, 3));
  return recent <= sessionBests[3];
}

/** Strength score = (bench + squat + deadlift e1RM) ÷ bodyweight. */
export function strengthScore(
  e: { bench: number; squat: number; deadlift: number },
  bodyweight: number,
): number {
  if (bodyweight <= 0) return 0;
  return (e.bench + e.squat + e.deadlift) / bodyweight;
}
