import { addDays } from './dates';
import { projectGoal, projectionCone } from './projection';
import { dailyAverages, emaTrend, lsSlope, weeklyRate, weeklyRateSamples } from './trend';

function series(start: string, days: number, startLb: number, perWeek: number, noise = 0) {
  return Array.from({ length: days }, (_, i) => ({
    date: addDays(start, i),
    lb: startLb + (perWeek / 7) * i + (i % 2 === 0 ? noise : -noise),
  }));
}

describe('trend weight', () => {
  it('EMA starts at the first value and moves 10% toward each new weigh-in', () => {
    const t = emaTrend([
      { date: '2026-10-26', lb: 140 },
      { date: '2026-10-27', lb: 142 },
    ]);
    expect(t[0].trend).toBe(140);
    expect(t[1].trend).toBeCloseTo(140.2, 5);
  });

  it('averages multiple weigh-ins on one day', () => {
    expect(
      dailyAverages([
        { date: '2026-10-26', lb: 140 },
        { date: '2026-10-26', lb: 141 },
      ]),
    ).toEqual([{ date: '2026-10-26', lb: 140.5 }]);
  });

  it('smooths water noise', () => {
    const t = emaTrend(series('2026-10-26', 30, 140, 0, 1.5));
    const last = t[t.length - 1].trend;
    expect(Math.abs(last - 140)).toBeLessThan(0.5);
  });

  it('least-squares slope', () => {
    expect(
      lsSlope([
        { x: 0, y: 1 },
        { x: 1, y: 3 },
        { x: 2, y: 5 },
      ]),
    ).toBeCloseTo(2);
    expect(lsSlope([{ x: 1, y: 1 }])).toBeNull();
  });

  it('weekly rate over 14 days recovers a steady 0.7 lb/wk gain once the EMA settles', () => {
    const t = emaTrend(series('2026-10-26', 60, 140, 0.7));
    const r = weeklyRate(t, addDays('2026-10-26', 59));
    expect(r).not.toBeNull();
    expect(r!).toBeGreaterThan(0.6);
    expect(r!).toBeLessThan(0.75);
    expect(weeklyRateSamples(t, addDays('2026-10-26', 59), 4)).toHaveLength(4);
  });
});

describe('projection', () => {
  it('is honest: 140 → 160 at 0.6 lb/wk is ~33 weeks, not Dec 31', () => {
    const p = projectGoal({
      currentLb: 140,
      goalLb: 160,
      today: '2026-10-26',
      fourWeekRate: 0.6,
      rateSamples: [0.5, 0.6, 0.7, 0.6],
    });
    expect(p.weeks!).toBeCloseTo(33.3, 1);
    expect(p.date! > '2027-05-01').toBe(true);
    expect(p.lowDate! < p.date!).toBe(true);
    expect(p.highDate! > p.date!).toBe(true);
  });

  it('clamps unrealistic rates to 0.2–1.2 lb/wk', () => {
    const fast = projectGoal({
      currentLb: 140,
      goalLb: 160,
      today: '2026-10-26',
      fourWeekRate: 3,
      rateSamples: [],
    });
    expect(fast.rateUsed).toBe(1.2);
    expect(fast.clamped).toBe(true);
    const flat = projectGoal({
      currentLb: 140,
      goalLb: 160,
      today: '2026-10-26',
      fourWeekRate: -0.3,
      rateSamples: [],
    });
    expect(flat.rateUsed).toBe(0.2);
    expect(flat.stalled).toBe(true);
  });

  it('uses a default rate when there is no data yet', () => {
    const p = projectGoal({
      currentLb: 140,
      goalLb: 160,
      today: '2026-10-26',
      fourWeekRate: null,
      rateSamples: [],
    });
    expect(p.basis).toBe('default');
    expect(p.weeks).toBe(40);
  });

  it('reports reached when at goal', () => {
    expect(
      projectGoal({ currentLb: 160, goalLb: 160, today: '2026-10-26', fourWeekRate: 0.5, rateSamples: [] })
        .reached,
    ).toBe(true);
  });

  it('works for loss goals', () => {
    const p = projectGoal({
      currentLb: 164,
      goalLb: 160,
      today: '2027-06-14',
      fourWeekRate: -1,
      rateSamples: [],
    });
    expect(p.weeks).toBe(4);
  });

  it('cone runs from current weight to goal with lo ≤ mid ≤ hi', () => {
    const p = projectGoal({
      currentLb: 140,
      goalLb: 145,
      today: '2026-10-26',
      fourWeekRate: 0.5,
      rateSamples: [0.3, 0.7],
    });
    const cone = projectionCone(140, p, '2026-10-26');
    expect(cone[0].mid).toBe(140);
    expect(cone[cone.length - 1].lo).toBe(145);
    for (const c of cone) {
      expect(c.lo).toBeLessThanOrEqual(c.hi);
    }
  });
});
