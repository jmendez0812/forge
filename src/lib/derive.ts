import type { AppSettings } from '@/db/settings';
import { BIG_SHAKE_KCAL } from '@/db/seed/nutrition';
import type {
  Exercise,
  FoodLog,
  Hydration,
  Macros,
  MealPlanDay,
  Phase,
  Profile,
  ProgramDay,
  Recovery,
  SetLog,
  Shake,
  SupplementDef,
  SupplementLog,
  WeightEntry,
  WorkoutSession,
} from '@/db/types';
import { addDays, rangeKeys, startOfWeek, weekday, type DateKey } from '@/engine/dates';
import { CUT_BOOSTERS, fitPlanDay, type FitResult } from '@/engine/fitter';
import type { InsightContext, WeekSummary } from '@/engine/insights';
import { activePhase, blockInfo, targetsFor, weeklyTable, type Targets } from '@/engine/phase';
import {
  deloadPrescription,
  lowEnergyPrescription,
  suggestNext,
  warmupRamp,
  type SessionHistory,
  type Suggestion,
} from '@/engine/progression';
import { coachLine, readiness, recoveryScore, type Readiness } from '@/engine/readiness';
import { e1rm, isStalled, muscleVolume, type HistSet } from '@/engine/strength';
import { adherenceScore, shakeStreak, trainingStreak, type DayAdherence } from '@/engine/streaks';
import { emaTrend, mean, trendAt, weeklyRate, weeklyRateSamples, type TrendPoint } from '@/engine/trend';

export interface Core {
  profile: Profile;
  settings: AppSettings;
  phases: Phase[];
  weights: WeightEntry[];
  sessions: WorkoutSession[];
  exercises: Exercise[];
  exMap: Map<string, Exercise>;
  programDays: ProgramDay[];
  foodLogs: FoodLog[];
  recovery: Recovery[];
  suppDefs: SupplementDef[];
  suppLogs: SupplementLog[];
  hydration: Hydration[];
  shakes: Shake[];
  mealPlan: MealPlanDay[];
}

export const ZERO: Macros = { kcal: 0, p: 0, c: 0, f: 0 };
export const sumMacros = (logs: readonly Macros[]): Macros =>
  logs.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), ZERO);

export const isShakeLog = (l: FoodLog) => l.source === 'shake' || l.slot === 'shake';
export const isBigShake = (l: FoodLog) => isShakeLog(l) && l.kcal >= BIG_SHAKE_KCAL;

export function shakeDaysOf(logs: readonly FoodLog[]): Set<DateKey> {
  return new Set(logs.filter(isShakeLog).map((l) => l.date));
}

export function effectiveTargets(core: Core, date: DateKey): Targets & { phase: Phase | null } {
  const phase = activePhase(core.phases, date);
  const t = targetsFor(phase);
  return {
    ...t,
    kcal: core.settings.kcalOverride ?? t.kcal,
    protein: core.settings.proteinOverride ?? t.protein,
    phase,
  };
}

export function programDayFor(core: Pick<Core, 'programDays'>, date: DateKey): ProgramDay | undefined {
  return core.programDays.find((d) => d.weekday === weekday(date));
}

export const restWeekdays = (days: readonly ProgramDay[]) =>
  days.filter((d) => d.focus === 'rest').map((d) => d.weekday);

// ── Weight ────────────────────────────────────────────────────────────────

export interface WeightStats {
  trend: TrendPoint[];
  current: number | null;
  latestRaw: number | null;
  rate14: number | null;
  rate4w: number | null;
  samples: number[];
  /** [this week, last week] rates for adaptive calories. */
  weeklyRates: number[];
}

export function weightStats(weights: readonly WeightEntry[], today: DateKey): WeightStats {
  const trend = emaTrend(weights.filter((w) => w.date <= today));
  const enough = trend.length >= 2;
  return {
    trend,
    current: trendAt(trend, today),
    latestRaw: trend.length ? trend[trend.length - 1].lb : null,
    rate14: enough ? weeklyRate(trend, today, 14) : null,
    rate4w: trend.length >= 7 ? weeklyRate(trend, today, 28) : null,
    samples: weeklyRateSamples(trend, today, 4),
    weeklyRates: [weeklyRate(trend, today, 8), weeklyRate(trend, addDays(today, -7), 8)].filter(
      (x): x is number => x !== null,
    ),
  };
}

// ── Training ──────────────────────────────────────────────────────────────

export const completed = (sessions: readonly WorkoutSession[]) => sessions.filter((s) => s.endedAt !== null);

export function sessionHistory(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  excludeId?: string,
): SessionHistory[] {
  return completed(sessions)
    .filter((s) => s.id !== excludeId && s.sets.some((x) => x.exerciseId === exerciseId && x.completed))
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((s) => ({ date: s.date, sets: s.sets.filter((x) => x.exerciseId === exerciseId) }));
}

export function histSets(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  excludeId?: string,
): HistSet[] {
  const out: HistSet[] = [];
  for (const s of sessions) {
    if (s.id === excludeId) continue;
    for (const x of s.sets) if (x.exerciseId === exerciseId && x.completed) out.push({ ...x, date: s.date });
  }
  return out;
}

export interface BuildOptions {
  date: DateKey;
  lowEnergy: boolean;
  deload: boolean;
}

let setSeq = 0;
const sid = () => `set-${Date.now().toString(36)}-${(setSeq++).toString(36)}`;

/** Planned sets for one exercise (warm-ups + working) given mode and progression history. */
export function planExerciseSets(
  ex: Exercise,
  slot: ProgramDay['exerciseSlots'][number],
  sessions: readonly WorkoutSession[],
  opts: Omit<BuildOptions, 'date'>,
  excludeId?: string,
): { sets: SetLog[]; suggestion: Suggestion } | null {
  const suggestion = suggestNext({
    repRange: slot.repRange,
    increment: ex.increment,
    equipment: ex.equipment,
    history: sessionHistory(ex.id, sessions, excludeId),
    fallbackWeight: slot.startWeight,
  });
  let sets = slot.sets;
  let weight = suggestion.weight;
  if (opts.lowEnergy) {
    const le = lowEnergyPrescription(sets, weight, ex.isCompound, ex.equipment);
    if (!le) return null;
    ({ sets, weight } = le);
  } else if (opts.deload) {
    ({ sets, weight } = deloadPrescription(sets, weight, ex.equipment));
  }
  const reps = ex.unit === 'reps' ? suggestion.repGoal : slot.repRange[0];
  const out: SetLog[] = [];
  if (ex.isCompound && weight > 0) {
    warmupRamp(weight, ex.equipment).forEach((w, i) =>
      out.push({
        id: sid(),
        exerciseId: ex.id,
        setIndex: i,
        weightLb: w.weight,
        reps: w.reps,
        rpe: null,
        isWarmup: true,
        completed: false,
        isPR: false,
      }),
    );
  }
  for (let i = 0; i < sets; i++) {
    out.push({
      id: sid(),
      exerciseId: ex.id,
      setIndex: i,
      weightLb: weight,
      reps,
      rpe: null,
      isWarmup: false,
      completed: false,
      isPR: false,
    });
  }
  return { sets: out, suggestion: { ...suggestion, weight } };
}

export function buildSession(
  day: ProgramDay,
  exMap: ReadonlyMap<string, Exercise>,
  sessions: readonly WorkoutSession[],
  opts: BuildOptions,
): WorkoutSession {
  const sets: SetLog[] = [];
  const order: string[] = [];
  const slotOf: Record<string, string> = {};
  for (const slot of [...day.exerciseSlots].sort((a, b) => a.order - b.order)) {
    const ex = exMap.get(slot.exerciseId);
    if (!ex) continue;
    const planned = planExerciseSets(ex, slot, sessions, opts);
    if (!planned) continue;
    sets.push(...planned.sets);
    order.push(ex.id);
    slotOf[ex.id] = slot.id;
  }
  return {
    id: `ws-${opts.date}-${Date.now().toString(36)}`,
    date: opts.date,
    programDayId: day.id,
    startedAt: Date.now(),
    endedAt: null,
    lowEnergy: opts.lowEnergy,
    deload: opts.deload,
    rating: null,
    notes: '',
    sets,
    exerciseOrder: order,
    slotOf,
  };
}

export function sessionVolume(s: WorkoutSession): number {
  return s.sets.filter((x) => x.completed && !x.isWarmup).reduce((a, x) => a + x.weightLb * x.reps, 0);
}

export function plannedWorkingSets(day: ProgramDay | undefined, deload: boolean): number {
  if (!day) return 0;
  return day.exerciseSlots.reduce((a, s) => a + (deload ? Math.max(1, s.sets - 1) : s.sets), 0);
}

export function bestE1rmByDate(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
): { date: DateKey; e1rm: number; volume: number }[] {
  return completed(sessions)
    .filter((s) => s.sets.some((x) => x.exerciseId === exerciseId && x.completed && !x.isWarmup))
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => {
      const w = s.sets.filter((x) => x.exerciseId === exerciseId && x.completed && !x.isWarmup);
      return {
        date: s.date,
        e1rm: Math.max(...w.map((x) => e1rm(x.weightLb, x.reps))),
        volume: w.reduce((a, x) => a + x.weightLb * x.reps, 0),
      };
    });
}

export const BIG3 = { bench: 'bench-press', squat: 'back-squat', deadlift: 'deadlift' } as const;

export function big3(core: Core): { bench: number; squat: number; deadlift: number } {
  const start = core.settings.startLifts;
  const best = (id: string, fallback: number) => {
    const h = bestE1rmByDate(id, core.sessions);
    return h.length ? Math.max(...h.map((x) => x.e1rm)) : fallback;
  };
  return {
    bench: best(BIG3.bench, start.bench),
    squat: best(BIG3.squat, start.squat),
    deadlift: best(BIG3.deadlift, start.deadlift),
  };
}

export function weekMuscleSets(core: Core, from: DateKey, to: DateKey) {
  const sets = completed(core.sessions)
    .filter((s) => s.date >= from && s.date <= to)
    .flatMap((s) => s.sets.filter((x) => x.completed));
  return muscleVolume(sets, core.exMap);
}

export function stalledLifts(core: Core): string[] {
  const out: string[] = [];
  for (const ex of core.exercises.filter((e) => e.isCompound)) {
    const bests = bestE1rmByDate(ex.id, core.sessions)
      .map((x) => x.e1rm)
      .reverse();
    if (isStalled(bests)) out.push(ex.name);
  }
  return out;
}

export function recentPRs(
  core: Core,
  from: DateKey,
): { name: string; weight: number; reps: number; date: DateKey }[] {
  return completed(core.sessions)
    .filter((s) => s.date >= from)
    .flatMap((s) =>
      s.sets
        .filter((x) => x.isPR && x.completed)
        .map((x) => ({
          name: core.exMap.get(x.exerciseId)?.name ?? x.exerciseId,
          weight: x.weightLb,
          reps: x.reps,
          date: s.date,
        })),
    );
}

// ── Recovery / readiness ─────────────────────────────────────────────────

export const recoveryOn = (rows: readonly Recovery[], date: DateKey) => rows.find((r) => r.date === date);

export function recoveryAvg(rows: readonly Recovery[], today: DateKey, days = 7): number | null {
  const from = addDays(today, -(days - 1));
  return mean(
    rows
      .filter((r) => r.date >= from && r.date <= today)
      .map(recoveryScore)
      .filter((x): x is number => x !== null),
  );
}

export function readinessFor(core: Core, today: DateKey): { r: Readiness; line: string } {
  const rec = recoveryOn(core.recovery, today);
  const y = addDays(today, -1);
  const yLogs = core.foodLogs.filter((l) => l.date === y);
  const target = effectiveTargets(core, y).kcal;
  const input = {
    sleepH: rec?.sleepH ?? null,
    energy: rec?.energy ?? null,
    soreness: rec?.soreness ?? null,
    stress: rec?.stress ?? null,
    yesterdayKcalRatio: yLogs.length ? sumMacros(yLogs).kcal / target : null,
    recovery7dAvg: recoveryAvg(core.recovery, addDays(today, -1)),
  };
  const r = readiness(input);
  const day = programDayFor(core, today);
  const deload = blockInfo(core.phases, today, core.profile.startDate)?.isDeload ?? false;
  return { r, line: coachLine(r, input, { restDay: day?.focus === 'rest', deload }) };
}

// ── Nutrition plan ────────────────────────────────────────────────────────

export function fittedPlan(core: Core, date: DateKey): FitResult | null {
  const plan = core.mealPlan.find((d) => d.weekday === weekday(date));
  if (!plan) return null;
  const t = effectiveTargets(core, date);
  const lean = core.shakes.find((s) => s.lean);
  const cut = t.phase?.type === 'cut';
  return fitPlanDay(plan, {
    kcalTarget: t.kcal,
    proteinTarget: t.protein,
    phaseType: t.phase?.type ?? 'bulk',
    leanShake: lean,
    extraFlex: cut ? CUT_BOOSTERS : undefined,
  });
}

export function defaultShakeKcal(core: Core, date: DateKey): number {
  return effectiveTargets(core, date).phase?.type === 'cut'
    ? (core.shakes.find((s) => s.lean)?.kcal ?? 380)
    : 1100;
}

// ── Adherence / insights ────────────────────────────────────────────────

export function suppsDueCount(defs: readonly SupplementDef[], trainingDay: boolean): number {
  return defs.filter((d) => d.active && (trainingDay || (d.timing !== 'pre' && d.timing !== 'post'))).length;
}

export function dayAdherence(core: Core, date: DateKey): DayAdherence {
  const day = programDayFor(core, date);
  const training = !!day && day.focus !== 'rest';
  const t = effectiveTargets(core, date);
  const tot = sumMacros(core.foodLogs.filter((l) => l.date === date));
  const due = suppsDueCount(core.suppDefs, training);
  const taken = new Set(core.suppLogs.filter((l) => l.date === date).map((l) => l.supplementId)).size;
  return {
    workoutDone: training ? core.sessions.some((s) => s.date === date && s.endedAt !== null) : null,
    kcalOk: tot.kcal >= t.kcal * 0.9,
    proteinOk: tot.p >= t.protein * 0.95,
    supplementsOk: due === 0 || taken / due >= 0.8,
  };
}

export function adherenceRange(core: Core, from: DateKey, to: DateKey): number {
  return adherenceScore(rangeKeys(from, to).map((d) => dayAdherence(core, d)));
}

export function streaks(core: Core, today: DateKey) {
  const done = new Set(completed(core.sessions).map((s) => s.date));
  return {
    shake: shakeStreak(shakeDaysOf(core.foodLogs), today),
    training: trainingStreak(done, today, restWeekdays(core.programDays)),
  };
}

export function expectedWeightOn(core: Core, date: DateKey): number | null {
  const rows = weeklyTable(
    core.phases,
    core.profile.startDate,
    core.settings.startWeightLb,
    core.settings.startLifts,
    60,
  );
  const row = rows.find((r) => r.start <= date && date <= r.end);
  return row ? row.targetLb : null;
}

export function insightContext(core: Core, today: DateKey, nowMin: number): InsightContext {
  const ws = weightStats(core.weights, today);
  const t = effectiveTargets(core, today);
  const weekStart = startOfWeek(today);
  const shakeDays = shakeDaysOf(core.foodLogs);
  const daysSoFar = rangeKeys(weekStart, today).filter((d) => d !== today || nowMin >= 12 * 60);
  const last7 = rangeKeys(addDays(today, -6), today);
  const proteinDays = last7.map((d) => core.foodLogs.filter((l) => l.date === d)).filter((ls) => ls.length);
  const sleep = core.recovery
    .filter((r) => r.date >= last7[0] && r.sleepH !== null)
    .map((r) => r.sleepH as number);
  const st = streaks(core, today);
  const expected = expectedWeightOn(core, today);
  const bi = blockInfo(core.phases, today, core.profile.startDate);
  return {
    today,
    shakeMissedThisWeek: daysSoFar.filter((d) => d >= core.profile.startDate && !shakeDays.has(d)).length,
    proteinAvg7: proteinDays.length >= 3 ? (mean(proteinDays.map((ls) => sumMacros(ls).p)) ?? null) : null,
    proteinTarget: t.protein,
    weeklyRates: core.weights.length >= 10 ? ws.weeklyRates : [],
    band: t.phase?.weeklyGainTargetLb ?? [0.5, 1],
    phaseType: t.phase?.type ?? 'bulk',
    recoveryAvg7:
      core.recovery.filter((r) => r.date >= last7[0]).length >= 3 ? recoveryAvg(core.recovery, today) : null,
    stalledLifts: stalledLifts(core),
    sleepAvg7: sleep.length >= 3 ? mean(sleep) : null,
    recentPRs: recentPRs(core, addDays(today, -6)),
    shakeStreak: st.shake,
    trainingStreak: st.training,
    labDue: core.settings.labReminderDate,
    behindLb:
      ws.current !== null && expected !== null && core.weights.length >= 10 ? expected - ws.current : null,
    deloadWeek: bi?.isDeload ?? false,
  };
}

export function weekSummary(core: Core, weekStart: DateKey): WeekSummary {
  const end = addDays(weekStart, 6);
  const days = rangeKeys(weekStart, end);
  const t = effectiveTargets(core, weekStart);
  const logDays = days.map((d) => core.foodLogs.filter((l) => l.date === d)).filter((l) => l.length);
  const trend = emaTrend(core.weights);
  const a = trendAt(trend, addDays(weekStart, -1));
  const b = trendAt(trend, end);
  const sleep = core.recovery
    .filter((r) => r.date >= weekStart && r.date <= end && r.sleepH !== null)
    .map((r) => r.sleepH as number);
  const shakeDays = shakeDaysOf(core.foodLogs);
  const vol = weekMuscleSets(core, weekStart, end);
  return {
    start: weekStart,
    adherencePct: Math.round(adherenceRange(core, weekStart, end) * 100),
    avgKcal: mean(logDays.map((l) => sumMacros(l).kcal)),
    kcalTarget: t.kcal,
    avgProtein: mean(logDays.map((l) => sumMacros(l).p)),
    proteinTarget: t.protein,
    weightDelta: a !== null && b !== null ? b - a : null,
    sleepAvg: mean(sleep),
    sessions: completed(core.sessions).filter((s) => s.date >= weekStart && s.date <= end).length,
    plannedSessions: core.programDays.filter((d) => d.focus !== 'rest').length,
    shakes: days.filter((d) => shakeDays.has(d)).length,
    prs: recentPRs(core, weekStart).filter((p) => p.date <= end),
    setsByMuscle: [...vol.entries()]
      .filter(([m]) => m !== 'cardio')
      .map(([muscle, v]) => ({ muscle, sets: Math.round(v.sets * 10) / 10 }))
      .sort((x, y) => y.sets - x.sets),
  };
}

export function weeklyShakeWeight(
  core: Core,
  today: DateKey,
  weeks = 12,
): { shakes: number; deltaLb: number }[] {
  const trend = emaTrend(core.weights);
  const shakeDays = shakeDaysOf(core.foodLogs);
  const out: { shakes: number; deltaLb: number }[] = [];
  for (let i = 1; i <= weeks; i++) {
    const start = addDays(startOfWeek(today), -7 * i);
    const end = addDays(start, 6);
    const a = trendAt(trend, addDays(start, -1));
    const b = trendAt(trend, end);
    if (a === null || b === null) continue;
    out.push({ shakes: rangeKeys(start, end).filter((d) => shakeDays.has(d)).length, deltaLb: b - a });
  }
  return out;
}
