import { addDays, type DateKey } from '@/engine/dates';
import { fitPlanDay } from '@/engine/fitter';
import { activePhase, targetsFor } from '@/engine/phase';
import { buildSession } from '@/lib/derive';
import { db, uid } from './db';
import type { FoodLog, Recovery, SupplementLog, WeightEntry, WorkoutSession } from './types';

/** Deterministic pseudo-random so demo data is stable between runs. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Generates `days` of plausible history ending yesterday: weigh-ins trending ~+0.6 lb/wk, completed
 * sessions with gentle progression, plan meals + shakes (~85% adherence), recovery and supplements.
 * Intended for demos/screenshots; it never touches seed tables.
 */
export async function loadSampleHistory(today: DateKey, days = 42): Promise<void> {
  const r = rng(42);
  const [phases, programDays, exercises, mealPlan, shakes, supps] = await Promise.all([
    db.phases.toArray(),
    db.programDays.toArray(),
    db.exercises.toArray(),
    db.mealPlan.toArray(),
    db.shakes.toArray(),
    db.supplementDefs.toArray(),
  ]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const weights: WeightEntry[] = [];
  const foods: FoodLog[] = [];
  const recovery: Recovery[] = [];
  const suppLogs: SupplementLog[] = [];
  const sessions: WorkoutSession[] = [];
  const start = addDays(today, -days);
  const startLb = 140 - (days / 7) * 0.6;
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const wd = ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const trendLb = startLb + (i / 7) * 0.6;
    if (r() > 0.12)
      weights.push({
        id: uid(),
        date,
        lb: Math.round((trendLb + (r() - 0.5) * 2.2) * 10) / 10,
        source: 'manual',
      });

    const phase = activePhase(phases, date);
    const t = targetsFor(phase);
    const plan = mealPlan.find((m) => m.weekday === wd);
    const shakeDay = r() > 0.15;
    if (plan) {
      const fit = fitPlanDay(plan, {
        kcalTarget: t.kcal,
        proteinTarget: t.protein,
        phaseType: phase?.type ?? 'bulk',
      });
      for (const s of fit.slots) {
        if (!s.included) continue;
        if (s.slot === 'shake') {
          if (!shakeDay) continue;
          const sh = shakes[0];
          foods.push({
            id: uid(),
            date,
            slot: 'shake',
            name: `${sh.name} shake`,
            source: 'shake',
            shakeId: sh.id,
            kcal: sh.kcal,
            p: sh.p,
            c: sh.c,
            f: sh.f,
            loggedAt: Date.parse(`${date}T14:00:00Z`),
          });
        } else if (r() > 0.1) {
          foods.push({
            id: uid(),
            date,
            slot: s.slot,
            name: s.name,
            source: 'plan',
            ...s.scaled,
            loggedAt: Date.parse(`${date}T16:00:00Z`),
          });
        }
      }
    }
    const sleepH = Math.round((6.4 + r() * 2.4) * 4) / 4;
    recovery.push({
      id: date,
      date,
      sleepH,
      sleepQ: Math.round(5 + r() * 4),
      energy: Math.round(5 + r() * 4),
      soreness: Math.round(2 + r() * 5),
      stress: Math.round(2 + r() * 4),
      coldPlunge: r() > 0.75,
      foamRoll: r() > 0.5,
      stretch: r() > 0.5,
      walk: r() > 0.4,
      windDown: r() > 0.4,
      notes: '',
    });
    for (const s of supps)
      if (s.active && r() > 0.15)
        suppLogs.push({ id: uid(), date, supplementId: s.id, takenAt: Date.parse(`${date}T12:00:00Z`) });

    const day = programDays.find((p) => p.weekday === wd);
    if (day && day.focus !== 'rest' && r() > 0.1) {
      const s = buildSession(day, exMap, sessions, {
        date,
        lowEnergy: false,
        deload: phase?.type === 'deload',
      });
      const range = new Map(day.exerciseSlots.map((x) => [x.exerciseId, x.repRange]));
      s.sets = s.sets.map((x) => {
        const [lo, hi] = range.get(x.exerciseId) ?? [8, 10];
        const reps = x.isWarmup
          ? x.reps
          : Math.min(hi, Math.max(lo - 1, Math.round(lo + r() * (hi - lo + 1))));
        return { ...x, reps, rpe: x.isWarmup ? null : 8, completed: true };
      });
      s.startedAt = Date.parse(`${date}T21:00:00Z`);
      s.endedAt = s.startedAt + 55 * 60_000;
      s.rating = 4;
      sessions.push(s);
    }
  }
  await db.transaction(
    'rw',
    [db.weights, db.foodLogs, db.recovery, db.supplementLogs, db.sessions],
    async () => {
      await db.weights.bulkAdd(weights);
      await db.foodLogs.bulkAdd(foods);
      await db.recovery.bulkPut(recovery);
      await db.supplementLogs.bulkAdd(suppLogs);
      await db.sessions.bulkAdd(sessions);
    },
  );
}
