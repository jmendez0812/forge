export interface RecoveryLike {
  sleepH: number | null;
  sleepQ: number | null;
  energy: number | null;
  soreness: number | null;
  stress: number | null;
}

/** Daily recovery score on a 1–10 scale (mean of available signals; soreness/stress inverted). */
export function recoveryScore(r: RecoveryLike | null | undefined): number | null {
  if (!r) return null;
  const parts: number[] = [];
  if (r.sleepH !== null) parts.push(Math.min(10, Math.max(1, (r.sleepH / 8) * 10)));
  if (r.sleepQ !== null) parts.push(r.sleepQ);
  if (r.energy !== null) parts.push(r.energy);
  if (r.soreness !== null) parts.push(11 - r.soreness);
  if (r.stress !== null) parts.push(11 - r.stress);
  if (!parts.length) return null;
  return parts.reduce((s, x) => s + x, 0) / parts.length;
}

export interface ReadinessInput {
  sleepH: number | null;
  energy: number | null;
  soreness: number | null;
  stress: number | null;
  /** Yesterday's kcal ÷ target. */
  yesterdayKcalRatio: number | null;
  /** 7-day mean recovery score (1–10). */
  recovery7dAvg: number | null;
}

export type ReadinessBand = 'go' | 'normal' | 'dial';

export interface Readiness {
  score: number;
  band: ReadinessBand;
  label: string;
  /** Fraction of the weighting backed by real data (0–1). */
  confidence: number;
  missing: string[];
  suggestLowEnergy: boolean;
}

const WEIGHTS = { sleep: 0.3, energy: 0.2, soreness: 0.2, stress: 0.1, fuel: 0.1, recovery: 0.1 } as const;
const NEUTRAL = 0.6;
const c01 = (x: number) => Math.min(1, Math.max(0, x));

export function readiness(input: ReadinessInput): Readiness {
  const comps: Record<keyof typeof WEIGHTS, number | null> = {
    sleep: input.sleepH === null ? null : c01((input.sleepH - 4) / 4),
    energy: input.energy === null ? null : c01((input.energy - 1) / 9),
    soreness: input.soreness === null ? null : c01((10 - input.soreness) / 9),
    stress: input.stress === null ? null : c01((10 - input.stress) / 9),
    fuel: input.yesterdayKcalRatio === null ? null : input.yesterdayKcalRatio >= 0.9 ? 1 : 0,
    recovery: input.recovery7dAvg === null ? null : c01((input.recovery7dAvg - 1) / 9),
  };
  let score = 0;
  let confidence = 0;
  const missing: string[] = [];
  for (const k of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) {
    const v = comps[k];
    if (v === null) missing.push(k);
    else confidence += WEIGHTS[k];
    score += WEIGHTS[k] * (v ?? NEUTRAL);
  }
  const s = Math.round(score * 100);
  const band: ReadinessBand = s >= 75 ? 'go' : s >= 55 ? 'normal' : 'dial';
  return {
    score: s,
    band,
    label: band === 'go' ? 'Go hard' : band === 'normal' ? 'Normal' : 'Dial it back',
    confidence,
    missing,
    suggestLowEnergy: band === 'dial',
  };
}

/** One-sentence coaching line for the Today hero. */
export function coachLine(
  r: Readiness,
  input: ReadinessInput,
  opts: { deload?: boolean; restDay?: boolean } = {},
): string {
  if (opts.restDay) return 'Rest day — walk, foam roll, stretch, prep meals and aim for 8–9 h sleep.';
  if (opts.deload) return 'Deload week — drop the last set and keep loads at 60–65%. Recovery is the work.';
  if (r.confidence < 0.3)
    return 'Log sleep and energy for a real readiness score — until then, train as planned.';
  if (input.sleepH !== null && input.sleepH < 6)
    return `Only ${input.sleepH}h sleep — switch on low-energy mode and keep it crisp.`;
  if (r.band === 'dial')
    return 'Recovery is low — low-energy mode: 2 working sets, compounds only, −20% weight.';
  if (input.sleepH !== null && input.sleepH < 7)
    return `Slept ${input.sleepH}h — keep today's volume, skip the extra set.`;
  if (input.yesterdayKcalRatio !== null && input.yesterdayKcalRatio < 0.9)
    return 'Yesterday came in under on calories — get the shake in early and train as planned.';
  if (input.soreness !== null && input.soreness >= 7)
    return 'Soreness is high — extend the warm-up and stay at RPE 8.';
  if (r.band === 'go') return 'Green light — chase a top-of-range set on your first compound.';
  return 'Solid baseline — hit your targets and leave one rep in the tank.';
}
