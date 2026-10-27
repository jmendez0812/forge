import { adaptiveCalories } from './adaptive';
import { absVisibility, basePlan, labFlag, navyBodyFat, paceSecPerMile } from './body';
import { aisleFor, buildGroceryList, parseIngredient } from './grocery';
import { generateInsights, shakeCorrelation, weeklyRecommendations, type InsightContext } from './insights';
import { coachLine, readiness, recoveryScore } from './readiness';
import { adherenceScore, shakeStreak, trainingStreak } from './streaks';

describe('adaptive calories', () => {
  const band = [0.5, 1.0] as const;
  it('+150 after 2 weeks below band, −150 after 2 above, none when mixed', () => {
    expect(adaptiveCalories({ weeklyRates: [0.2, 0.1], band, currentAdjust: 0 })!.delta).toBe(150);
    expect(adaptiveCalories({ weeklyRates: [1.4, 1.2], band, currentAdjust: 0 })!.delta).toBe(-150);
    expect(adaptiveCalories({ weeklyRates: [0.2, 0.7], band, currentAdjust: 0 })).toBeNull();
    expect(adaptiveCalories({ weeklyRates: [0.2], band, currentAdjust: 0 })).toBeNull();
  });
  it('respects the per-phase cap', () => {
    expect(adaptiveCalories({ weeklyRates: [0.1, 0.1], band, currentAdjust: 450 })).toBeNull();
  });
  it('mirrors during a cut', () => {
    const cut = [-1.25, -0.75] as const;
    expect(adaptiveCalories({ weeklyRates: [-1.8, -1.6], band: cut, currentAdjust: 0 })!.delta).toBe(150);
    expect(adaptiveCalories({ weeklyRates: [-0.2, -0.3], band: cut, currentAdjust: 0 })!.delta).toBe(-150);
  });
});

describe('readiness', () => {
  it('perfect inputs → Go hard', () => {
    const r = readiness({
      sleepH: 8.5,
      energy: 10,
      soreness: 1,
      stress: 1,
      yesterdayKcalRatio: 1,
      recovery7dAvg: 10,
    });
    expect(r.score).toBe(100);
    expect(r.band).toBe('go');
    expect(r.confidence).toBeCloseTo(1);
  });
  it('poor inputs → Dial it back + low-energy suggestion', () => {
    const r = readiness({
      sleepH: 5,
      energy: 3,
      soreness: 8,
      stress: 8,
      yesterdayKcalRatio: 0.7,
      recovery7dAvg: 4,
    });
    expect(r.band).toBe('dial');
    expect(r.suggestLowEnergy).toBe(true);
  });
  it('weights: sleep 30 / energy 20 / soreness 20 / stress 10 / fuel 10 / 7d 10', () => {
    const r = readiness({
      sleepH: 8,
      energy: 1,
      soreness: 10,
      stress: 10,
      yesterdayKcalRatio: 0.5,
      recovery7dAvg: 1,
    });
    expect(r.score).toBe(30);
  });
  it('missing data → neutral with low confidence', () => {
    const r = readiness({
      sleepH: null,
      energy: null,
      soreness: null,
      stress: null,
      yesterdayKcalRatio: null,
      recovery7dAvg: null,
    });
    expect(r.score).toBe(60);
    expect(r.confidence).toBe(0);
  });
  it('coach line mentions short sleep', () => {
    const input = { sleepH: 6.5, energy: 7, soreness: 3, stress: 3, yesterdayKcalRatio: 1, recovery7dAvg: 7 };
    expect(coachLine(readiness(input), input)).toContain('6.5h');
  });
  it('recovery score 1–10', () => {
    expect(recoveryScore({ sleepH: 8, sleepQ: 10, energy: 10, soreness: 1, stress: 1 })).toBe(10);
    expect(recoveryScore(null)).toBeNull();
  });
});

describe('streaks & adherence', () => {
  it('shake streak counts back from today, or from yesterday if today is pending', () => {
    const s = new Set(['2026-10-24', '2026-10-25', '2026-10-26']);
    expect(shakeStreak(s, '2026-10-26')).toBe(3);
    expect(shakeStreak(s, '2026-10-27')).toBe(3);
    expect(shakeStreak(s, '2026-10-28')).toBe(0);
  });
  it('training streak: rest days (Sun) do not break it', () => {
    const done = new Set([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-02',
    ]);
    expect(trainingStreak(done, '2026-11-02', [7])).toBe(7);
    expect(trainingStreak(new Set(['2026-10-26', '2026-10-28']), '2026-10-28', [7])).toBe(1);
  });
  it('adherence = mean of checks; rest days exclude the workout', () => {
    expect(adherenceScore([{ workoutDone: true, kcalOk: true, proteinOk: true, supplementsOk: true }])).toBe(
      1,
    );
    expect(
      adherenceScore([{ workoutDone: null, kcalOk: true, proteinOk: false, supplementsOk: true }]),
    ).toBeCloseTo(2 / 3);
    expect(adherenceScore([])).toBe(0);
  });
});

describe('insights', () => {
  const base: InsightContext = {
    today: '2026-11-05',
    shakeMissedThisWeek: 0,
    proteinAvg7: 175,
    proteinTarget: 170,
    weeklyRates: [0.6, 0.6],
    band: [0.5, 1],
    phaseType: 'bulk',
    recoveryAvg7: 7.5,
    stalledLifts: [],
    sleepAvg7: 8,
    recentPRs: [],
    shakeStreak: 3,
    trainingStreak: 3,
    labDue: null,
    behindLb: null,
    deloadWeek: false,
  };
  it('quiet when everything is on track', () => {
    expect(generateInsights(base)).toEqual([]);
  });
  it('ranks shake misses and recovery issues highest', () => {
    const out = generateInsights({
      ...base,
      shakeMissedThisWeek: 2,
      recoveryAvg7: 5.5,
      sleepAvg7: 6.2,
      weeklyRates: [0.1, 0.0],
    });
    expect(out[0].id).toBe('shake-missed');
    expect(out[1].id).toBe('recovery-low');
    expect(out.map((i) => i.id)).toContain('weight-flat');
    expect(out.map((i) => i.id)).toContain('sleep-low');
  });
  it('streak milestones, PRs, lab due, behind pace', () => {
    const ids = generateInsights({
      ...base,
      shakeStreak: 7,
      recentPRs: [{ name: 'Bench', weight: 165, reps: 6 }],
      labDue: '2026-11-05',
      behindLb: 2,
      stalledLifts: ['Squat'],
    }).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['streak-7', 'pr-Bench', 'lab-due', 'behind', 'stall-Squat']));
  });
  it('weekly review always yields 3 recommendations', () => {
    const recs = weeklyRecommendations(
      {
        start: '2026-10-26',
        adherencePct: 80,
        avgKcal: 2600,
        kcalTarget: 3050,
        avgProtein: 150,
        proteinTarget: 170,
        weightDelta: 0.1,
        sleepAvg: 6.5,
        sessions: 5,
        plannedSessions: 6,
        shakes: 4,
        prs: [],
        setsByMuscle: [],
      },
      [0.5, 0.75],
    );
    expect(recs).toHaveLength(3);
    expect(recs[0]).toContain('shakes');
  });
  it('shake correlation', () => {
    expect(
      shakeCorrelation([
        { shakes: 7, deltaLb: 0.8 },
        { shakes: 3, deltaLb: 0.1 },
      ]),
    ).toEqual({ highAvg: 0.8, lowAvg: 0.1, nHigh: 1, nLow: 1 });
    expect(shakeCorrelation([{ shakes: 7, deltaLb: 0.8 }])).toBeNull();
  });
});

describe('grocery list', () => {
  it('parses quantities and units', () => {
    expect(parseIngredient('1.5 c sweet potato')).toEqual({ qty: 1.5, unit: 'c', name: 'sweet potato' });
    expect(parseIngredient('4 eggs')).toEqual({ qty: 4, unit: '', name: 'eggs' });
    expect(parseIngredient('2 scoop whey')).toEqual({ qty: 2, unit: 'scoop', name: 'whey' });
    expect(parseIngredient('salt to taste').qty).toBe(1);
  });
  it('sums across the week and groups by aisle', () => {
    const g = buildGroceryList([
      ['4 eggs', '1 c whole milk'],
      ['2 eggs', '1 tbsp peanut butter', '1 c almond milk'],
    ]);
    const dairy = g.find((x) => x.aisle === 'Dairy & Eggs')!;
    expect(dairy.items.find((i) => i.name === 'eggs')!.qty).toBe(6);
    expect(aisleFor('peanut butter')).toBe('Pantry');
    expect(aisleFor('almond milk')).toBe('Beverages');
    expect(aisleFor('frozen mango')).toBe('Frozen');
  });
});

describe('body + misc', () => {
  it('Navy body fat (male)', () => {
    const bf = navyBodyFat({ sex: 'male', heightIn: 70, waistIn: 30, neckIn: 14.5 })!;
    expect(bf).toBeGreaterThan(9);
    expect(bf).toBeLessThan(14);
    expect(navyBodyFat({ sex: 'male', heightIn: 70, waistIn: 14, neckIn: 15 })).toBeNull();
  });
  it('abs visibility meter', () => {
    expect(absVisibility(11)).toBe(1);
    expect(absVisibility(22)).toBe(0);
    expect(absVisibility(17)).toBeCloseTo(0.5);
  });
  it('lab flags and pace', () => {
    expect(labFlag(204, 100, 199)).toBe('H');
    expect(labFlag(60, 39, null)).toBe('');
    expect(paceSecPerMile(3, 1800)).toBe(600);
  });
  it('run base plan caps +10%/wk with a week-4 cutback', () => {
    const p = basePlan(10);
    expect(p[1].total).toBeCloseTo(11);
    expect(p[2].total).toBeCloseTo(12.1);
    expect(p[3].total).toBeLessThan(p[2].total);
    expect(p[0].easy).toHaveLength(3);
  });
});
