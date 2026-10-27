import { PHASES } from '@/db/seed/phases';
import { activePhase, blockInfo, shouldStartCut, targetsFor, weeklyTable } from './phase';
import { reflowPhases } from './reflow';

const START = '2026-10-26';

describe('phase engine', () => {
  it('first launch: Block 1 · Week 1 of 10 · Re-adapt', () => {
    const b = blockInfo(PHASES, START, START)!;
    expect(b.phase.name).toBe('Re-adapt');
    expect(b.block).toBe(1);
    expect(b.weekOfBlock).toBe(1);
    expect(b.totalWeeks).toBe(10);
    expect(b.daysLeftInBlock).toBe(69);
    expect(targetsFor(b.phase).kcal).toBe(3050);
  });

  it('week 5 (Thanksgiving) and week 10 are deloads', () => {
    const w5 = blockInfo(PHASES, '2026-11-26', START)!;
    expect(w5.programWeek).toBe(5);
    expect(w5.isDeload).toBe(true);
    const w10 = blockInfo(PHASES, '2026-12-30', START)!;
    expect(w10.programWeek).toBe(10);
    expect(w10.isDeload).toBe(true);
    expect(blockInfo(PHASES, '2026-12-10', START)!.isDeload).toBe(false);
  });

  it('Block 2 starts Jan 4 2027', () => {
    const b = blockInfo(PHASES, '2027-01-04', START)!;
    expect(b.block).toBe(2);
    expect(b.weekOfBlock).toBe(1);
  });

  it('falls back to the first / last phase outside the plan', () => {
    expect(activePhase(PHASES, '2026-01-01')!.id).toBe('p1');
    expect(activePhase(PHASES, '2030-01-01')!.id).toBe('p8');
  });

  it('kcalAdjust feeds the targets', () => {
    expect(targetsFor({ ...PHASES[0], kcalAdjust: 150 }).kcal).toBe(3200);
  });

  it('weekly table derives weight targets and deload flags', () => {
    const rows = weeklyTable(PHASES, START, 140, { bench: 155, squat: 255, deadlift: 255 }, 10);
    expect(rows).toHaveLength(10);
    expect(rows[4].deload).toBe(true);
    expect(rows[9].deload).toBe(true);
    expect(rows[9].targetLb).toBeGreaterThanOrEqual(144);
    expect(rows[9].targetLb).toBeLessThanOrEqual(148);
  });

  it('cut trigger at trend ≥ 158 in Block 3', () => {
    expect(shouldStartCut(158.2, PHASES[6])).toBe(true);
    expect(shouldStartCut(155, PHASES[6])).toBe(false);
    expect(shouldStartCut(159, PHASES[5])).toBe(false);
  });
});

describe("I'm behind reflow", () => {
  it('shifts the current phase end and all later phases by N weeks, leaving finished ones', () => {
    const { phases, diff } = reflowPhases(PHASES, '2026-11-18', 2);
    const p1 = phases.find((p) => p.id === 'p1')!;
    const p2 = phases.find((p) => p.id === 'p2')!;
    const p3 = phases.find((p) => p.id === 'p3')!;
    expect(p1.endDate).toBe('2026-11-15');
    expect(p2.startDate).toBe('2026-11-16');
    expect(p2.endDate).toBe('2026-12-06');
    expect(p3.startDate).toBe('2026-12-07');
    expect(diff.find((d) => d.id === 'p1')).toBeUndefined();
    expect(diff).toHaveLength(PHASES.length - 1);
  });

  it('zero weeks is a no-op', () => {
    expect(reflowPhases(PHASES, START, 0).diff).toHaveLength(0);
  });
});
