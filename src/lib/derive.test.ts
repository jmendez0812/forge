import { EXERCISES } from '@/db/seed/exercises';
import { PROGRAM } from '@/db/seed/program';
import { buildSession } from './derive';

const exMap = new Map(EXERCISES.map((e) => [e.id, e]));
const monday = PROGRAM.find((d) => d.weekday === 1)!;
const working = (s: ReturnType<typeof buildSession>, id: string) =>
  s.sets.filter((x) => x.exerciseId === id && !x.isWarmup);

describe('session building', () => {
  it('normal Monday: bench 4 × 155 with a warm-up ramp', () => {
    const s = buildSession(monday, exMap, [], { date: '2026-10-26', lowEnergy: false, deload: false });
    expect(working(s, 'bench-press')).toHaveLength(4);
    expect(working(s, 'bench-press')[0].weightLb).toBe(155);
    expect(s.sets.filter((x) => x.exerciseId === 'bench-press' && x.isWarmup).map((x) => x.weightLb)).toEqual(
      [80, 110, 130],
    );
    expect(s.exerciseOrder).toHaveLength(6);
  });

  it('deload weeks auto-reduce volume (drop a set) and load (~62%)', () => {
    const s = buildSession(monday, exMap, [], { date: '2026-11-23', lowEnergy: false, deload: true });
    expect(working(s, 'bench-press')).toHaveLength(3);
    expect(working(s, 'bench-press')[0].weightLb).toBe(95);
    expect(working(s, 'cable-fly-low-high')).toHaveLength(2);
  });

  it('low-energy mode keeps compounds only, 2 sets, −20%', () => {
    const s = buildSession(monday, exMap, [], { date: '2026-10-26', lowEnergy: true, deload: false });
    expect(s.exerciseOrder).toEqual(['bench-press', 'incline-db-press', 'weighted-dip']);
    expect(working(s, 'bench-press')).toHaveLength(2);
    expect(working(s, 'bench-press')[0].weightLb).toBe(125);
  });
});
