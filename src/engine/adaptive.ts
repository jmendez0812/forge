export interface AdaptiveInput {
  /** Weekly trend rates, newest first (lb/week, signed). */
  weeklyRates: readonly number[];
  /** Phase gain band [min, max] (signed; cuts are negative). */
  band: readonly [number, number];
  /** Adjustment already applied in this phase. */
  currentAdjust: number;
  /** Maximum total adjustment magnitude per phase. */
  cap?: number;
  step?: number;
}

export interface AdaptiveSuggestion {
  delta: number;
  reason: string;
}

/**
 * Weekly adaptive calories. Two consecutive weeks below the band → +step; above → −step.
 * Works for cuts too because the band is signed (losing too fast = below band → eat more).
 */
export function adaptiveCalories(input: AdaptiveInput): AdaptiveSuggestion | null {
  const { weeklyRates, band, currentAdjust } = input;
  const cap = input.cap ?? 450;
  const step = input.step ?? 150;
  if (weeklyRates.length < 2) return null;
  const [w1, w2] = weeklyRates;
  const [lo, hi] = band;
  const fmt = (r: number) => `${r >= 0 ? '+' : ''}${r.toFixed(2)} lb/wk`;
  const cut = hi < 0;
  if (w1 < lo && w2 < lo) {
    if (currentAdjust + step > cap) return null;
    return {
      delta: step,
      reason: cut
        ? `Losing too fast two weeks running (${fmt(w2)}, ${fmt(w1)}) vs target ${fmt(lo)} to ${fmt(hi)}. Add ${step} kcal to protect muscle.`
        : `Trend gain below target two weeks running (${fmt(w2)}, ${fmt(w1)}) vs ${fmt(lo)}–${fmt(hi)}. Add ${step} kcal/day.`,
    };
  }
  if (w1 > hi && w2 > hi) {
    if (currentAdjust - step < -cap) return null;
    return {
      delta: -step,
      reason: cut
        ? `Fat loss slower than target two weeks running (${fmt(w2)}, ${fmt(w1)}). Trim ${step} kcal/day.`
        : `Gaining faster than target two weeks running (${fmt(w2)}, ${fmt(w1)}) — likely extra fat. Trim ${step} kcal/day.`,
    };
  }
  return null;
}
