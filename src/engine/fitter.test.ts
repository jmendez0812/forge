import { MEAL_PLAN, SHAKES } from '@/db/seed/nutrition';
import { CUT_BOOSTERS, fitPlanDay, lowAppetitePlan, similarMeals } from './fitter';

const lean = SHAKES.find((s) => s.lean)!;
const coreTotal = (d: (typeof MEAL_PLAN)[number]) =>
  d.slots.filter((s) => s.core).reduce((a, s) => a + s.kcal, 0);

describe('meal plan sanity', () => {
  it('core-only days total ≈ 3,060–3,240 kcal', () => {
    for (const d of MEAL_PLAN) {
      const t = coreTotal(d);
      expect(t).toBeGreaterThanOrEqual(3060);
      expect(t).toBeLessThanOrEqual(3240);
    }
  });

  it('adding one flex slot lands ≈ 3,340–3,620 kcal', () => {
    for (const d of MEAL_PLAN) {
      for (const f of d.slots.filter((s) => !s.core)) {
        const t = coreTotal(d) + f.kcal;
        expect(t).toBeGreaterThanOrEqual(3340);
        expect(t).toBeLessThanOrEqual(3620);
      }
    }
  });
});

describe('Plan Fitter', () => {
  for (const target of [3000, 3200, 3400]) {
    it(`hits ±100 kcal of ${target} on all 7 days with protein ≥ 95%`, () => {
      for (const d of MEAL_PLAN) {
        const r = fitPlanDay(d, { kcalTarget: target, proteinTarget: 172, phaseType: 'bulk' });
        expect(Math.abs(r.delta)).toBeLessThanOrEqual(100);
        expect(r.proteinOk).toBe(true);
        expect(r.scale).toBeGreaterThanOrEqual(0.85);
        expect(r.scale).toBeLessThanOrEqual(1.15);
        for (const s of r.slots) if (s.core) expect(s.included).toBe(true);
      }
    });
  }

  it('cut phases swap the 1,100 kcal shake for the lean shake and still fit 2,500', () => {
    for (const d of MEAL_PLAN) {
      const r = fitPlanDay(d, {
        kcalTarget: 2500,
        proteinTarget: 210,
        phaseType: 'cut',
        leanShake: lean,
        extraFlex: CUT_BOOSTERS,
      });
      expect(r.swappedShake).toBe(true);
      expect(r.slots.find((s) => s.slot === 'shake')!.kcal).toBe(380);
      expect(Math.abs(r.delta)).toBeLessThanOrEqual(100);
      expect(r.proteinOk).toBe(true);
    }
  });

  it('prefers no scaling when a flex combination already fits', () => {
    const mon = MEAL_PLAN[0];
    const r = fitPlanDay(mon, { kcalTarget: 3400, proteinTarget: 170, phaseType: 'bulk' });
    expect(r.scale).toBe(1);
    expect(r.totals.kcal).toBe(3400);
  });
});

describe('low appetite + swaps', () => {
  it('re-plans with liquid calories first', () => {
    const picks = lowAppetitePlan(1200, [
      { name: 'toast', kcal: 360, p: 16, c: 48, f: 14, liquid: false },
      { name: 'shake', kcal: 900, p: 38, c: 105, f: 36, liquid: true },
      { name: 'milk', kcal: 300, p: 16, c: 24, f: 16, liquid: true },
    ]);
    expect(picks[0].liquid).toBe(true);
    expect(picks.map((p) => p.name)).toEqual(['shake', 'milk']);
    expect(lowAppetitePlan(0, [])).toEqual([]);
  });

  it('suggests same-slot meals with similar macros', () => {
    const pool = MEAL_PLAN.flatMap((d) => d.slots);
    const lunch = MEAL_PLAN[0].slots.find((s) => s.slot === 'lunch')!;
    const sims = similarMeals(lunch, pool);
    expect(sims.length).toBeGreaterThan(0);
    expect(sims.every((s) => s.slot === 'lunch' && s.name !== lunch.name)).toBe(true);
  });
});
