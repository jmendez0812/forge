import { diffDays, fmtKey, type DateKey } from './dates';
import { STREAK_MILESTONES } from './streaks';

export type Tone = 'good' | 'warn' | 'bad' | 'info';

export interface Insight {
  id: string;
  priority: number;
  tone: Tone;
  title: string;
  body: string;
  action?: { label: string; to: string };
}

export interface InsightContext {
  today: DateKey;
  /** Days in the current week (Mon→today) with no shake logged, excluding today before noon. */
  shakeMissedThisWeek: number;
  proteinAvg7: number | null;
  proteinTarget: number;
  /** Weekly trend rates newest first. */
  weeklyRates: readonly number[];
  band: readonly [number, number];
  phaseType: string;
  recoveryAvg7: number | null;
  stalledLifts: readonly string[];
  sleepAvg7: number | null;
  recentPRs: readonly { name: string; weight: number; reps: number }[];
  shakeStreak: number;
  trainingStreak: number;
  labDue: DateKey | null;
  /** Trend vs where the plan expected to be. Positive = behind (for gain phases). */
  behindLb: number | null;
  deloadWeek: boolean;
}

/** Rules that emit ranked insight cards (highest priority first). */
export function generateInsights(ctx: InsightContext): Insight[] {
  const out: Insight[] = [];
  const gaining = ctx.band[1] > 0;

  if (ctx.shakeMissedThisWeek >= 2) {
    out.push({
      id: 'shake-missed',
      priority: 90,
      tone: 'bad',
      title: `Shake missed ${ctx.shakeMissedThisWeek} days this week`,
      body: 'Skipped shakes are your #1 historical failure (139 lb last time). Set it up tonight: shaker + oats in the bag.',
      action: { label: 'Open Shake lab', to: '/fuel/shakes' },
    });
  }

  if (ctx.proteinAvg7 !== null && ctx.proteinAvg7 < ctx.proteinTarget * 0.9) {
    out.push({
      id: 'protein-low',
      priority: 70,
      tone: 'warn',
      title: `Protein averaging ${Math.round(ctx.proteinAvg7)} g`,
      body: `That's under 90% of your ${ctx.proteinTarget} g target. Add a post-workout whey + milk (≈35 g).`,
      action: { label: 'Log food', to: '/fuel' },
    });
  }

  const [w1, w2] = ctx.weeklyRates;
  if (gaining && w1 !== undefined && w2 !== undefined && w1 < 0.2 && w2 < 0.2) {
    out.push({
      id: 'weight-flat',
      priority: 80,
      tone: 'warn',
      title: 'Weight flat for 2+ weeks',
      body: `Trend moved ${w2.toFixed(1)} then ${w1.toFixed(1)} lb/wk. Add 150 kcal/day — easiest is +1 flex snack.`,
      action: { label: 'Review calories', to: '/plan' },
    });
  }

  if (ctx.recoveryAvg7 !== null && ctx.recoveryAvg7 < 6) {
    out.push({
      id: 'recovery-low',
      priority: 85,
      tone: 'bad',
      title: `Recovery avg ${ctx.recoveryAvg7.toFixed(1)} / 10 — deload recommended`,
      body: 'Drop the last set of each exercise and use 60–65% loads this week. Prioritise sleep.',
      action: { label: 'Open Recover', to: '/recover' },
    });
  } else if (ctx.deloadWeek) {
    out.push({
      id: 'deload-week',
      priority: 60,
      tone: 'info',
      title: 'Scheduled deload week',
      body: 'Volume −20% and 60–65% load are applied automatically in the runner. Keep the shake and protein.',
    });
  }

  for (const name of ctx.stalledLifts.slice(0, 2)) {
    out.push({
      id: `stall-${name}`,
      priority: 55,
      tone: 'warn',
      title: `${name} stalled 3 sessions`,
      body: 'Hold the weight, add a rep per session, and check sleep/calories. If it persists, reset 10%.',
    });
  }

  if (ctx.sleepAvg7 !== null && ctx.sleepAvg7 < 7) {
    out.push({
      id: 'sleep-low',
      priority: 65,
      tone: 'warn',
      title: `Sleep averaging ${ctx.sleepAvg7.toFixed(1)} h`,
      body: 'Growth happens asleep. Magnesium at 21:30, screens off, aim for 8–9 h.',
      action: { label: 'Wind-down', to: '/recover' },
    });
  }

  for (const pr of ctx.recentPRs.slice(0, 1)) {
    out.push({
      id: `pr-${pr.name}`,
      priority: 75,
      tone: 'good',
      title: `New PR: ${pr.name}`,
      body: `${pr.weight} lb × ${pr.reps}. The plan is working — keep the surplus.`,
    });
  }

  const milestone = [...STREAK_MILESTONES].reverse().find((m) => ctx.shakeStreak === m);
  if (milestone) {
    out.push({
      id: `streak-${milestone}`,
      priority: 72,
      tone: 'good',
      title: `${milestone}-day shake streak`,
      body: 'Consistency beats everything. This is exactly what was missing last time.',
    });
  }

  if (ctx.labDue) {
    const d = diffDays(ctx.today, ctx.labDue);
    if (d <= 14) {
      out.push({
        id: 'lab-due',
        priority: d <= 0 ? 88 : 50,
        tone: d <= 0 ? 'warn' : 'info',
        title: d <= 0 ? 'Fasted lipid panel due' : `Lipid panel due ${fmtKey(ctx.labDue)}`,
        body: '10–12 h fast, water only. Last draw (Nov 2025) was non-fasting, which inflates triglycerides.',
        action: { label: 'Health & Labs', to: '/health' },
      });
    }
  }

  if (ctx.behindLb !== null && ctx.behindLb >= 1.5 && gaining) {
    out.push({
      id: 'behind',
      priority: 78,
      tone: 'warn',
      title: `${ctx.behindLb.toFixed(1)} lb behind plan`,
      body: 'Options: add 150 kcal/day, push the phase dates back, or both. Use “I’m behind” to reflow.',
      action: { label: "I'm behind", to: '/plan' },
    });
  }

  return out.sort((a, b) => b.priority - a.priority);
}

export interface WeekSummary {
  start: DateKey;
  adherencePct: number;
  avgKcal: number | null;
  kcalTarget: number;
  avgProtein: number | null;
  proteinTarget: number;
  weightDelta: number | null;
  sleepAvg: number | null;
  sessions: number;
  plannedSessions: number;
  shakes: number;
  prs: readonly { name: string; weight: number; reps: number }[];
  setsByMuscle: readonly { muscle: string; sets: number }[];
}

/** Exactly three specific recommendations for the weekly review. */
export function weeklyRecommendations(w: WeekSummary, band: readonly [number, number]): string[] {
  const recs: { p: number; t: string }[] = [];
  if (w.shakes < 6)
    recs.push({
      p: 10,
      t: `Only ${w.shakes}/7 shakes — prep the dry mix the night before and set the 10:00 reminder.`,
    });
  if (w.avgKcal !== null && w.avgKcal < w.kcalTarget * 0.9)
    recs.push({
      p: 9,
      t: `Calories averaged ${Math.round(w.avgKcal)} vs ${w.kcalTarget}. Add one flex slot (≈350 kcal) on lighter days.`,
    });
  if (w.avgProtein !== null && w.avgProtein < w.proteinTarget * 0.95)
    recs.push({
      p: 8,
      t: `Protein ${Math.round(w.avgProtein)} g vs ${w.proteinTarget} g — add whey + milk post-workout.`,
    });
  if (w.weightDelta !== null && band[1] > 0 && w.weightDelta < band[0])
    recs.push({
      p: 7,
      t: `Trend moved ${w.weightDelta.toFixed(1)} lb — below the ${band[0]}–${band[1]} lb/wk band. Consider +150 kcal.`,
    });
  if (w.weightDelta !== null && band[1] > 0 && w.weightDelta > band[1] + 0.25)
    recs.push({
      p: 7,
      t: `Trend up ${w.weightDelta.toFixed(1)} lb — faster than needed. Trim 150 kcal to keep it lean.`,
    });
  if (w.sleepAvg !== null && w.sleepAvg < 7)
    recs.push({ p: 6, t: `Sleep averaged ${w.sleepAvg.toFixed(1)} h — lights out 30 min earlier.` });
  if (w.sessions < w.plannedSessions)
    recs.push({
      p: 5,
      t: `${w.sessions}/${w.plannedSessions} sessions — on busy days use low-energy mode instead of skipping.`,
    });
  const low = w.setsByMuscle.filter((m) => m.sets > 0 && m.sets < 10).map((m) => m.muscle);
  if (low.length)
    recs.push({ p: 4, t: `Low weekly sets for ${low.slice(0, 3).join(', ')} — add a set where it fits.` });
  if (w.prs.length)
    recs.push({
      p: 3,
      t: `${w.prs.length} PR${w.prs.length > 1 ? 's' : ''} this week — repeat the same warm-up and sleep routine.`,
    });
  const fill = [
    'Keep logging weight daily — the trend line needs data, not perfection.',
    'Take progress photos on Sunday in the same light.',
    'Keep 1 rep in reserve on the last set of compounds.',
  ];
  const out = recs.sort((a, b) => b.p - a.p).map((r) => r.t);
  for (const f of fill) if (out.length < 3) out.push(f);
  return out.slice(0, 3);
}

/** Correlation card: weekly weight change in weeks with ≥ 6 shakes vs fewer. */
export function shakeCorrelation(
  weeks: readonly { shakes: number; deltaLb: number }[],
): { highAvg: number; lowAvg: number; nHigh: number; nLow: number } | null {
  const hi = weeks.filter((w) => w.shakes >= 6);
  const lo = weeks.filter((w) => w.shakes < 6);
  if (!hi.length || !lo.length) return null;
  const avg = (xs: readonly { deltaLb: number }[]) => xs.reduce((s, x) => s + x.deltaLb, 0) / xs.length;
  return { highAvg: avg(hi), lowAvg: avg(lo), nHigh: hi.length, nLow: lo.length };
}
