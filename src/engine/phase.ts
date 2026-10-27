import type { Phase, PhaseType } from '@/db/types';
import { addDays, diffDays, type DateKey } from './dates';

export function sortPhases(phases: readonly Phase[]): Phase[] {
  return [...phases].sort((a, b) =>
    a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : a.order - b.order,
  );
}

/** Effective end date: explicit end, else the day before the next phase, else +12 weeks. */
export function phaseEnd(phase: Phase, phases: readonly Phase[]): DateKey {
  if (phase.endDate) return phase.endDate;
  const next = sortPhases(phases).find((p) => p.startDate > phase.startDate);
  return next ? addDays(next.startDate, -1) : addDays(phase.startDate, 12 * 7 - 1);
}

/** The phase row covering `date`. Before the program → first phase; after → last phase. */
export function activePhase(phases: readonly Phase[], date: DateKey): Phase | null {
  const sorted = sortPhases(phases);
  if (!sorted.length) return null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    if (p.startDate <= date && date <= phaseEnd(p, sorted)) return p;
  }
  return date < sorted[0].startDate ? sorted[0] : sorted[sorted.length - 1];
}

export interface Targets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function targetsFor(phase: Phase | null): Targets {
  if (!phase) return { kcal: 3000, protein: 170, carbs: 340, fat: 78 };
  return {
    kcal: phase.kcalTarget + (phase.kcalAdjust ?? 0),
    protein: phase.proteinG,
    carbs: phase.carbsG,
    fat: phase.fatG,
  };
}

export interface BlockInfo {
  phase: Phase;
  block: number;
  blockStart: DateKey;
  blockEnd: DateKey;
  weekOfBlock: number;
  totalWeeks: number;
  daysLeftInBlock: number;
  weekOfPhase: number;
  daysLeftInPhase: number;
  /** Week number since program start (1-based). */
  programWeek: number;
  isDeload: boolean;
  beforeStart: boolean;
}

export function blockInfo(phases: readonly Phase[], date: DateKey, programStart: DateKey): BlockInfo | null {
  const phase = activePhase(phases, date);
  if (!phase) return null;
  const sorted = sortPhases(phases);
  const inBlock = sorted.filter((p) => p.block === phase.block);
  const blockStart = inBlock[0].startDate;
  const blockEnd = phaseEnd(inBlock[inBlock.length - 1], sorted);
  const beforeStart = date < blockStart;
  const ref = beforeStart ? blockStart : date;
  const pEnd = phaseEnd(phase, sorted);
  return {
    phase,
    block: phase.block,
    blockStart,
    blockEnd,
    weekOfBlock: Math.floor(diffDays(blockStart, ref) / 7) + 1,
    totalWeeks: Math.ceil((diffDays(blockStart, blockEnd) + 1) / 7),
    daysLeftInBlock: Math.max(0, diffDays(ref, blockEnd)),
    weekOfPhase: Math.floor(diffDays(phase.startDate, ref) / 7) + 1,
    daysLeftInPhase: Math.max(0, diffDays(ref, pEnd)),
    programWeek: Math.max(1, Math.floor(diffDays(programStart, ref) / 7) + 1),
    isDeload: phase.type === 'deload',
    beforeStart,
  };
}

export const PHASE_LABEL: Record<PhaseType, string> = {
  rebuild: 'Rebuild',
  bulk: 'Lean bulk',
  cut: 'Cut',
  maintain: 'Maintain',
  deload: 'Deload',
};

const VOLUME: Record<PhaseType, string> = {
  rebuild: 'Moderate · 3–4 sets',
  bulk: 'High · 4 sets',
  cut: 'Maintain · 3–4 sets',
  maintain: 'Moderate',
  deload: '−20% · drop last set',
};
const INTENSITY: Record<PhaseType, string> = {
  rebuild: 'RPE 7–8',
  bulk: 'RPE 8–9',
  cut: 'RPE 8 · keep load',
  maintain: 'RPE 7–8',
  deload: '60–65% load',
};

export interface WeekRow {
  week: number;
  start: DateKey;
  end: DateKey;
  phase: Phase;
  kcal: number;
  volume: string;
  intensity: string;
  targetLb: number;
  deload: boolean;
  lifts: { bench: number; squat: number; deadlift: number };
}

/**
 * Week-by-week plan table derived entirely from phase rows, so any edit/reflow updates it.
 * Weight target accumulates the midpoint of each phase's gain band.
 */
export function weeklyTable(
  phases: readonly Phase[],
  programStart: DateKey,
  startLb: number,
  startLifts: { bench: number; squat: number; deadlift: number },
  weeks = 30,
): WeekRow[] {
  const rows: WeekRow[] = [];
  let lb = startLb;
  const lifts = { ...startLifts };
  for (let w = 0; w < weeks; w++) {
    const start = addDays(programStart, w * 7);
    const phase = activePhase(phases, start);
    if (!phase) break;
    const deload = phase.type === 'deload';
    const [lo, hi] = phase.weeklyGainTargetLb;
    if (w > 0) {
      lb += deload ? 0 : (lo + hi) / 2;
      if (!deload) {
        const slow = phase.block > 1 ? 0.5 : 1;
        lifts.bench += 2.5 * slow;
        lifts.squat += 5 * slow;
        lifts.deadlift += 5 * slow;
      }
    }
    const t = targetsFor(phase);
    rows.push({
      week: w + 1,
      start,
      end: addDays(start, 6),
      phase,
      kcal: t.kcal,
      volume: VOLUME[phase.type],
      intensity: INTENSITY[phase.type],
      targetLb: Math.round(lb * 10) / 10,
      deload,
      lifts: {
        bench: Math.round(lifts.bench),
        squat: Math.round(lifts.squat),
        deadlift: Math.round(lifts.deadlift),
      },
    });
  }
  return rows;
}

/** Block 3 rule: the cut starts once trend weight reaches the threshold (or the user chooses). */
export function shouldStartCut(trendLb: number | null, phase: Phase | null, threshold = 158): boolean {
  return !!phase && phase.block === 3 && phase.type === 'bulk' && trendLb !== null && trendLb >= threshold;
}
