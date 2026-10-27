import type { Phase } from '@/db/types';
import { addDays, type DateKey } from './dates';
import { sortPhases } from './phase';

export interface PhaseDiff {
  id: string;
  name: string;
  from: [DateKey, DateKey | null];
  to: [DateKey, DateKey | null];
}

/**
 * "I'm behind": push the current phase's end and every later phase forward by N weeks.
 * Finished phases (and all logged history) are untouched.
 */
export function reflowPhases(
  phases: readonly Phase[],
  today: DateKey,
  weeks: number,
): { phases: Phase[]; diff: PhaseDiff[] } {
  const days = Math.round(weeks * 7);
  const diff: PhaseDiff[] = [];
  const next = sortPhases(phases).map((p) => {
    const ended = p.endDate !== null && p.endDate < today;
    if (ended || days === 0) return p;
    const started = p.startDate <= today;
    const startDate = started ? p.startDate : addDays(p.startDate, days);
    const endDate = p.endDate === null ? null : addDays(p.endDate, days);
    if (startDate === p.startDate && endDate === p.endDate) return p;
    diff.push({ id: p.id, name: p.name, from: [p.startDate, p.endDate], to: [startDate, endDate] });
    return { ...p, startDate, endDate };
  });
  return { phases: next, diff };
}
