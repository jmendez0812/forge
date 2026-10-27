/** U.S. Navy circumference body-fat estimate (inches). Male formula uses waist − neck. */
export function navyBodyFat(opts: {
  sex: 'male' | 'female';
  heightIn: number;
  waistIn: number;
  neckIn: number;
  hipIn?: number;
}): number | null {
  const { sex, heightIn, waistIn, neckIn, hipIn } = opts;
  if (sex === 'male') {
    if (waistIn - neckIn <= 0) return null;
    return 86.01 * Math.log10(waistIn - neckIn) - 70.041 * Math.log10(heightIn) + 36.76;
  }
  if (!hipIn || waistIn + hipIn - neckIn <= 0) return null;
  return 163.205 * Math.log10(waistIn + hipIn - neckIn) - 97.684 * Math.log10(heightIn) - 78.387;
}

/**
 * Abs-visibility meter: 0 at ≥ 22% body fat, 1 at the 10–12% target band.
 */
export function absVisibility(
  bodyFatPct: number | null,
  target: readonly [number, number] = [10, 12],
): number | null {
  if (bodyFatPct === null) return null;
  const top = 22;
  if (bodyFatPct <= target[1]) return 1;
  if (bodyFatPct >= top) return 0;
  return (top - bodyFatPct) / (top - target[1]);
}

export const lbToKg = (lb: number) => lb * 0.45359237;
export const kgToLb = (kg: number) => kg / 0.45359237;

export function labFlag(value: number, low: number | null, high: number | null): '' | 'H' | 'L' {
  if (high !== null && value > high) return 'H';
  if (low !== null && value < low) return 'L';
  return '';
}

/** Running pace in seconds per mile. */
export function paceSecPerMile(distanceMi: number, durationSec: number): number | null {
  return distanceMi > 0 ? durationSec / distanceMi : null;
}

/**
 * 4-week base plan: 3 easy runs + 1 long run, weekly mileage capped at +10%, every 4th week a
 * 25% cutback.
 */
export function basePlan(
  startWeeklyMi: number,
  weeks = 4,
): { week: number; total: number; easy: number[]; long: number }[] {
  const out: { week: number; total: number; easy: number[]; long: number }[] = [];
  let peak = Math.max(4, startWeeklyMi);
  for (let w = 1; w <= weeks; w++) {
    const cutback = w % 4 === 0;
    const total = cutback ? peak * 0.75 : w === 1 ? peak : (peak = peak * 1.1);
    const long = total * 0.34;
    const easy = (total - long) / 3;
    const r = (x: number) => Math.round(x * 10) / 10;
    out.push({ week: w, total: r(total), easy: [r(easy), r(easy), r(easy)], long: r(long) });
  }
  return out;
}
