import type { Macros, MealPlanDay, PhaseType, PlanSlot } from '@/db/types';

export interface FittedSlot extends PlanSlot {
  included: boolean;
  /** Macros after portion scaling (zeros when excluded). */
  scaled: Macros;
}

export interface FitResult {
  slots: FittedSlot[];
  scale: number;
  totals: Macros;
  target: number;
  delta: number;
  proteinTarget: number;
  proteinOk: boolean;
  swappedShake: boolean;
}

export interface FitOptions {
  kcalTarget: number;
  proteinTarget: number;
  phaseType: PhaseType;
  /** Replacement for the big shake in cut phases. */
  leanShake?: Macros & { name: string };
  /** Allowed portion scaling either side of 1.0 (default 0.15). */
  maxScale?: number;
  /** Extra optional add-ons the fitter may include (e.g. lean protein boosters in a cut). */
  extraFlex?: readonly PlanSlot[];
}

const sum = (xs: readonly Macros[]): Macros =>
  xs.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), {
    kcal: 0,
    p: 0,
    c: 0,
    f: 0,
  });

const scaleM = (m: Macros, s: number): Macros => ({
  kcal: Math.round(m.kcal * s),
  p: Math.round(m.p * s),
  c: Math.round(m.c * s),
  f: Math.round(m.f * s),
});

/**
 * Plan Fitter: core slots are always eaten; picks the subset of flex slots and a uniform portion
 * scale (±15%, shakes excluded) that lands closest to the kcal target while keeping protein ≥ 95% of target.
 * Prefers unscaled portions when the difference is small.
 */
export function fitPlanDay(day: MealPlanDay, opts: FitOptions): FitResult {
  const maxScale = opts.maxScale ?? 0.15;
  let swappedShake = false;
  const slots: PlanSlot[] = day.slots.map((s) => {
    if (opts.phaseType === 'cut' && s.slot === 'shake' && opts.leanShake && s.kcal > opts.leanShake.kcal) {
      swappedShake = true;
      const { name, kcal, p, c, f } = opts.leanShake;
      return { ...s, name, items: [name], kcal, p, c, f };
    }
    return s;
  });
  if (opts.extraFlex) slots.push(...opts.extraFlex.map((x) => ({ ...x, core: false })));
  const flexIdx = slots.map((s, i) => (s.core ? -1 : i)).filter((i) => i >= 0);
  const minP = opts.proteinTarget * 0.95;

  let best: { mask: number; scale: number; score: number } | null = null;
  for (let mask = 0; mask < 1 << flexIdx.length; mask++) {
    const inc = slots.filter((s, i) => s.core || (mask & (1 << flexIdx.indexOf(i))) !== 0);
    // Shakes are fixed recipes: only food portions scale.
    const fixed = sum(inc.filter((s) => s.slot === 'shake'));
    const base = sum(inc.filter((s) => s.slot !== 'shake'));
    if (base.kcal <= 0) continue;
    const steps = Math.round(maxScale * 100);
    for (let k = -steps; k <= steps; k++) {
      const s = 1 + k / 100;
      const kcal = fixed.kcal + base.kcal * s;
      const protein = fixed.p + base.p * s;
      const score =
        Math.abs(kcal - opts.kcalTarget) +
        (protein < minP ? 10_000 + (minP - protein) * 10 : 0) +
        Math.abs(s - 1) * 300;
      if (!best || score < best.score) best = { mask, scale: s, score };
    }
  }
  const mask = best?.mask ?? 0;
  const scale = best?.scale ?? 1;
  const fitted: FittedSlot[] = slots.map((s, i) => {
    const included = s.core || (mask & (1 << flexIdx.indexOf(i))) !== 0;
    return {
      ...s,
      included,
      scaled: included ? scaleM(s, s.slot === 'shake' ? 1 : scale) : { kcal: 0, p: 0, c: 0, f: 0 },
    };
  });
  const totals = sum(fitted.map((s) => s.scaled));
  return {
    slots: fitted,
    scale,
    totals,
    target: opts.kcalTarget,
    delta: totals.kcal - opts.kcalTarget,
    proteinTarget: opts.proteinTarget,
    proteinOk: totals.p >= minP,
    swappedShake,
  };
}

/** Lean protein add-ons used in cut phases, when bulk meals alone can't reach a 210 g target. */
export const CUT_BOOSTERS: readonly PlanSlot[] = [
  {
    slot: 'post',
    name: 'Extra whey scoop',
    items: ['1 scoop whey'],
    kcal: 120,
    p: 24,
    c: 3,
    f: 2,
    core: false,
  },
  {
    slot: 'night',
    name: 'Nonfat Greek yogurt cup',
    items: ['1 c nonfat Greek yogurt'],
    kcal: 130,
    p: 23,
    c: 9,
    f: 0,
    core: false,
  },
];

export interface LiquidOption extends Macros {
  name: string;
  liquid: boolean;
}

/**
 * Low-appetite mode: re-plan the remaining calories, liquid options first (they are easier to get
 * down), each option used at most once, until the remaining kcal is covered.
 */
export function lowAppetitePlan(remainingKcal: number, options: readonly LiquidOption[]): LiquidOption[] {
  if (remainingKcal <= 0) return [];
  const ordered = [...options].sort((a, b) => Number(b.liquid) - Number(a.liquid) || b.kcal - a.kcal);
  const picked: LiquidOption[] = [];
  let left = remainingKcal;
  for (const o of ordered) {
    if (left <= 50) break;
    if (o.kcal <= left + 150) {
      picked.push(o);
      left -= o.kcal;
    }
  }
  return picked;
}

/** Find meals (any weekday, same slot type) closest in macros, for "swap meal". */
export function similarMeals(target: PlanSlot, pool: readonly PlanSlot[], n = 4): PlanSlot[] {
  const dist = (a: Macros, b: Macros) =>
    Math.abs(a.kcal - b.kcal) / 50 +
    Math.abs(a.p - b.p) / 5 +
    Math.abs(a.c - b.c) / 15 +
    Math.abs(a.f - b.f) / 6;
  return pool
    .filter((p) => p.slot === target.slot && p.name !== target.name)
    .sort((a, b) => dist(a, target) - dist(b, target))
    .slice(0, n);
}
