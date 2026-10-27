import type { Equipment } from '@/db/types';

export interface LoggedSet {
  weightLb: number;
  reps: number;
  rpe: number | null;
  isWarmup: boolean;
  completed: boolean;
}

export interface SessionHistory {
  date: string;
  sets: readonly LoggedSet[];
}

export type ProgressionAction = 'start' | 'increase' | 'hold' | 'reduce';

export interface Suggestion {
  weight: number;
  action: ProgressionAction;
  reason: string;
  /** Rep goal for the next session. */
  repGoal: number;
}

const working = (s: SessionHistory) => s.sets.filter((x) => !x.isWarmup && x.completed);

function missedBottom(s: SessionHistory, min: number): boolean {
  const w = working(s);
  if (!w.length) return false;
  return w.filter((x) => x.reps < min).length > w.length / 2;
}

/**
 * Double progression. History is newest-first.
 * - All working sets at the top of the range with RPE ≤ 9 → add the exercise's increment.
 * - Majority of sets below the bottom 2 sessions in a row → hold; 3+ in a row → −10%.
 * - Otherwise hold the weight and add reps.
 */
export function suggestNext(opts: {
  repRange: readonly [number, number];
  increment: number;
  equipment: Equipment;
  history: readonly SessionHistory[];
  fallbackWeight: number;
}): Suggestion {
  const [min, max] = opts.repRange;
  const sessions = opts.history.filter((s) => working(s).length > 0);
  if (!sessions.length) {
    return {
      weight: opts.fallbackWeight,
      action: 'start',
      reason: 'Starting weight from the plan.',
      repGoal: min,
    };
  }
  const last = working(sessions[0]);
  const lastWeight = Math.max(...last.map((s) => s.weightLb));
  const topSets = last.filter((s) => s.weightLb === lastWeight);
  const allTop = topSets.every((s) => s.reps >= max && (s.rpe === null || s.rpe <= 9));
  if (allTop) {
    return {
      weight: lastWeight + opts.increment,
      action: 'increase',
      reason: `Hit ${max} reps on every set last time — add ${opts.increment} lb.`,
      repGoal: min,
    };
  }
  let missedStreak = 0;
  for (const s of sessions) {
    if (missedBottom(s, min)) missedStreak++;
    else break;
  }
  if (missedStreak >= 3) {
    const w = roundLoad(lastWeight * 0.9, opts.equipment);
    return {
      weight: w,
      action: 'reduce',
      reason: `Below ${min} reps for ${missedStreak} sessions — reset 10% and rebuild.`,
      repGoal: min,
    };
  }
  if (missedStreak === 2) {
    return {
      weight: lastWeight,
      action: 'hold',
      reason: `Below ${min} reps twice — hold the weight and focus on form.`,
      repGoal: min,
    };
  }
  const best = Math.max(...topSets.map((s) => s.reps));
  return {
    weight: lastWeight,
    action: 'hold',
    reason:
      best >= max
        ? `Same weight — bring every set up to ${max} reps, then it goes up.`
        : `Same weight — beat ${best} reps (aim for ${best + 1}).`,
    repGoal: Math.min(max, best + 1),
  };
}

export const PLATES = [45, 35, 25, 10, 5, 2.5] as const;
export const BAR_LB = 45;

/** Round to the nearest load the equipment can actually make. Barbell: 45 lb bar + pairs of plates. */
export function roundLoad(weight: number, equipment: Equipment): number {
  if (weight <= 0) return 0;
  switch (equipment) {
    case 'barbell':
      return Math.max(BAR_LB, Math.round(weight / 5) * 5);
    case 'ezbar':
      return Math.max(20, Math.round(weight / 5) * 5);
    case 'dumbbell':
    case 'kettlebell':
      return Math.max(5, Math.round(weight / 5) * 5);
    default:
      return Math.max(0, Math.round(weight / 5) * 5);
  }
}

/** Greedy plate breakdown per side for a barbell load. */
export function platesPerSide(weight: number, bar = BAR_LB): number[] {
  let side = (weight - bar) / 2;
  const out: number[] = [];
  for (const p of PLATES) {
    while (side >= p - 1e-9) {
      out.push(p);
      side -= p;
    }
  }
  return out;
}

export interface WarmupSet {
  pct: number;
  weight: number;
  reps: number;
}

/** 50 / 70 / 85% ramp rounded to real plate math; skipped for bodyweight or tiny loads. */
export function warmupRamp(workingWeight: number, equipment: Equipment): WarmupSet[] {
  if (workingWeight <= 0 || equipment === 'bodyweight' || equipment === 'cardio') return [];
  const ramp: [number, number][] = [
    [0.5, 8],
    [0.7, 5],
    [0.85, 3],
  ];
  const out: WarmupSet[] = [];
  for (const [pct, reps] of ramp) {
    const w = roundLoad(workingWeight * pct, equipment);
    if (w >= workingWeight) continue;
    if (out.length && out[out.length - 1].weight === w) continue;
    out.push({ pct, weight: w, reps });
  }
  return out;
}

/** Deload rule: drop the last set (−20% volume), 60–65% of normal load. */
export function deloadPrescription(
  sets: number,
  weight: number,
  equipment: Equipment,
): { sets: number; weight: number } {
  return { sets: Math.max(1, sets - 1), weight: roundLoad(weight * 0.625, equipment) };
}

/** Low-energy / sick protocol: compounds only, 2 working sets, −20% weight. Null = skip exercise. */
export function lowEnergyPrescription(
  sets: number,
  weight: number,
  isCompound: boolean,
  equipment: Equipment,
): { sets: number; weight: number } | null {
  if (!isCompound) return null;
  return { sets: Math.min(2, sets), weight: roundLoad(weight * 0.8, equipment) };
}
