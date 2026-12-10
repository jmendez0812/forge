import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { useShakeLogger } from '@/components/QuickAdd';
import { MetricTile, RingLegend, StreakFlame, TriRing } from '@/components/signature';
import {
  Banner,
  Card,
  DeltaChip,
  PageSkeleton,
  SectionHeader,
  Stagger,
  StaggerItem,
  cx,
} from '@/components/ui';
import { logFood, setKV, toggleSupplement, upsertRecovery } from '@/db/actions';
import { SLOT_LABEL, SLOT_TIME } from '@/db/seed/nutrition';
import type { SupplementDef } from '@/db/types';
import { addDays, diffDays, fmtKey, parseHHMM, rangeKeys, startOfWeek, type DateKey } from '@/engine/dates';
import { generateInsights } from '@/engine/insights';
import { blockInfo, PHASE_LABEL } from '@/engine/phase';
import { projectGoal } from '@/engine/projection';
import { useClock, useCore, useKV, useUnits } from '@/hooks/useForge';
import {
  completed,
  dayAdherence,
  defaultShakeKcal,
  effectiveTargets,
  fittedPlan,
  insightContext,
  isShakeLog,
  plannedWorkingSets,
  programDayFor,
  readinessFor,
  recoveryOn,
  streaks,
  sumMacros,
  weightStats,
  type Core,
} from '@/lib/derive';
import { haptic } from '@/lib/fx';
import { useInstallPrompt } from '@/lib/pwa';
import { useUI } from '@/store/ui';

function greeting(min: number) {
  return min < 12 * 60 ? 'Good morning' : min < 17 * 60 ? 'Good afternoon' : 'Good evening';
}

export function suppWindowStart(s: SupplementDef, workoutMin: number): number {
  switch (s.timing) {
    case 'am':
    case 'anytime':
      return 0;
    case 'pre':
      return workoutMin - 90;
    case 'post':
      return workoutMin + 30;
    case 'pm':
      return 12 * 60;
    case 'night':
      return 20 * 60;
  }
}

function WeekStrip({ core, today }: { core: Core; today: DateKey }) {
  const days = rangeKeys(startOfWeek(today), addDays(startOfWeek(today), 6));
  return (
    <div className="flex justify-between gap-1" role="list" aria-label="This week">
      {days.map((d) => {
        const future = d > today;
        const a = future ? null : dayAdherence(core, d);
        const pd = programDayFor(core, d);
        const score = a
          ? [a.kcalOk, a.proteinOk, a.supplementsOk, a.workoutDone ?? true].filter(Boolean).length / 4
          : 0;
        const state = future
          ? 'future'
          : score >= 0.99
            ? 'done'
            : score > 0.25
              ? 'partial'
              : d === today
                ? 'today'
                : 'missed';
        return (
          <div
            key={d}
            role="listitem"
            className="flex flex-1 flex-col items-center gap-1.5"
            aria-label={`${fmtKey(d, 'EEEE')}: ${pd?.name ?? ''}, ${state}`}
          >
            <span
              className={cx('text-[10px] font-semibold uppercase', d === today ? 'text-ink' : 'text-faint')}
            >
              {fmtKey(d, 'EEEEE')}
            </span>
            <span
              className={cx(
                'grid h-9 w-9 place-items-center rounded-full border text-[10px] font-bold transition',
                d === today && 'ring-2 ring-cyan/60 ring-offset-2 ring-offset-bg',
              )}
              style={{
                borderColor: state === 'future' ? 'var(--line)' : 'transparent',
                background:
                  state === 'done'
                    ? 'var(--grad)'
                    : state === 'partial'
                      ? 'rgba(127,119,221,.35)'
                      : state === 'missed'
                        ? 'rgba(255,92,92,.15)'
                        : 'rgba(255,255,255,.04)',
              }}
            >
              {state === 'done' ? (
                <Icon name="check" size={16} />
              ) : (
                <span className="text-mute">{pd?.short.slice(0, 2)}</span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Today() {
  const core = useCore();
  const { today, nowMin } = useClock();
  const nav = useNavigate();
  const u = useUnits();
  const toast = useUI((s) => s.toast);
  const openQuickAdd = useUI((s) => s.openQuickAdd);
  const logShake = useShakeLogger();
  const install = useInstallPrompt();
  const installDismissed = useKV('installDismissed', false);
  const lastBackup = useKV<string | null>('lastBackupAt', null);

  const d = useMemo(() => {
    if (!core) return null;
    const bi = blockInfo(core.phases, today, core.profile.startDate);
    const targets = effectiveTargets(core, today);
    const logs = core.foodLogs.filter((l) => l.date === today);
    const tot = sumMacros(logs);
    const day = programDayFor(core, today);
    const session = core.sessions
      .filter((s) => s.date === today)
      .sort((a, b) => b.startedAt - a.startedAt)[0];
    const rec = recoveryOn(core.recovery, today);
    const plan = fittedPlan(core, today);
    const taken = new Set(core.suppLogs.filter((l) => l.date === today).map((l) => l.supplementId));
    const training = day?.focus !== 'rest';
    const workoutMin = parseHHMM(core.settings.workoutTime);
    const dueSupps = core.suppDefs.filter(
      (s) =>
        s.active &&
        (training || (s.timing !== 'pre' && s.timing !== 'post')) &&
        suppWindowStart(s, workoutMin) <= nowMin,
    );
    const allDue = core.suppDefs.filter(
      (s) => s.active && (training || (s.timing !== 'pre' && s.timing !== 'post')),
    );
    const planned = session
      ? session.sets.filter((s) => !s.isWarmup).length
      : plannedWorkingSets(day, bi?.isDeload ?? false);
    const doneSets = session ? session.sets.filter((s) => !s.isWarmup && s.completed).length : 0;
    const restTasks = rec ? [rec.walk, rec.foamRoll, rec.stretch].filter(Boolean).length / 3 : 0;
    const trainV = training ? (session?.endedAt ? 1 : planned ? doneSets / planned : 0) : restTasks;
    const fuelV = (Math.min(1, tot.kcal / targets.kcal) + Math.min(1, tot.p / targets.protein)) / 2;
    const sleepV = rec?.sleepH ? Math.min(1, rec.sleepH / 8) : 0;
    const suppV = allDue.length ? allDue.filter((s) => taken.has(s.id)).length / allDue.length : 1;
    const recoverV = (sleepV + suppV) / 2;
    const ready = readinessFor(core, today);
    const ws = weightStats(core.weights, today);
    const proj =
      ws.current !== null
        ? projectGoal({
            currentLb: ws.current,
            goalLb: core.profile.goalWeights.final,
            today,
            fourWeekRate: ws.rate4w,
            rateSamples: ws.samples,
          })
        : null;
    const insights = generateInsights(insightContext(core, today, nowMin)).slice(0, 2);
    const st = streaks(core, today);
    const hasShake = logs.some(isShakeLog);
    return {
      bi,
      targets,
      logs,
      tot,
      day,
      session,
      rec,
      plan,
      taken,
      dueSupps,
      training,
      planned,
      doneSets,
      trainV,
      fuelV,
      recoverV,
      ready,
      ws,
      proj,
      insights,
      st,
      hasShake,
    };
  }, [core, today, nowMin]);

  if (!core || !d) return <PageSkeleton />;
  const {
    bi,
    targets,
    tot,
    day,
    session,
    rec,
    plan,
    taken,
    dueSupps,
    training,
    ready,
    ws,
    proj,
    insights,
    st,
    hasShake,
  } = d;
  const shakeKcal = defaultShakeKcal(core, today);
  const kcalLeft = Math.max(0, targets.kcal - tot.kcal);
  const loggedSlots = new Set(d.logs.map((l) => l.slot));
  const upcomingMeals = (plan?.slots ?? []).filter((s) => s.included && s.slot !== 'shake');
  const sick = rec?.fever || rec?.vomiting;

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3 pt-2">
        <div>
          <p className="text-sm text-mute">{fmtKey(today, 'EEEE, MMMM d')}</p>
          <h1 className="h1">
            {greeting(nowMin)}, <span className="grad-text">{core.profile.name}</span>
          </h1>
        </div>
        <button
          className="btn-ghost h-11 w-11 p-0 lg:hidden"
          aria-label="Search commands"
          onClick={() => useUI.getState().setPalette(true)}
        >
          <Icon name="search" size={18} />
        </button>
      </header>

      {bi && (
        <Link to="/plan" className="chip !py-1.5 !text-xs" aria-label="Open plan">
          <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" />
          Block {bi.block} · Week {bi.weekOfBlock} of {bi.totalWeeks} · {bi.phase.name}
          {bi.isDeload && <span className="text-cyan">· Deload</span>}
          <span className="text-faint">· {bi.daysLeftInBlock}d left</span>
        </Link>
      )}

      {sick && (
        <Banner
          tone="bad"
          icon="warning"
          title="Skip training today"
          body="Fever over 101 °F or vomiting logged. Rest, hydrate, keep protein and the shake if you can. Resume when symptom-free 24 h."
        />
      )}
      {rec?.abdominalPain && (
        <Banner
          tone="bad"
          icon="warning"
          title="Unexplained abdominal pain — contact a clinician"
          body="Don’t train through it. Add details to your physician notebook."
          action={
            <Link to="/health" className="btn-ghost !min-h-[36px] text-xs">
              Notebook
            </Link>
          }
        />
      )}

      <Card className="overflow-hidden !p-5" glow="#7f77dd">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-between">
          <TriRing
            train={d.trainV}
            fuel={d.fuelV}
            recover={d.recoverV}
            readiness={ready.r.score}
            label={ready.r.label}
          />
          <div className="w-full space-y-4 sm:max-w-[260px]">
            <RingLegend
              items={[
                {
                  name: 'Train',
                  value: training ? `${d.doneSets}/${d.planned} sets` : 'Rest day',
                  color: '#ff4f7b',
                },
                {
                  name: 'Fuel',
                  value: `${tot.kcal.toLocaleString()} / ${targets.kcal.toLocaleString()}`,
                  color: '#f0a030',
                },
                { name: 'Recover', value: `${Math.round(d.recoverV * 100)}%`, color: '#00d4ff' },
              ]}
            />
            <p className="text-sm leading-relaxed text-ink/90">{ready.line}</p>
            {ready.r.confidence < 0.5 && (
              <Link to="/recover" className="text-xs font-semibold text-cyan">
                Log sleep & energy →
              </Link>
            )}
          </div>
        </div>
      </Card>

      {!hasShake && nowMin >= 11 * 60 ? (
        <Banner
          tone="warn"
          pulse
          icon="shake"
          title={`Shake not logged — ${shakeKcal.toLocaleString()} kcal missing`}
          body="Skipped shakes are why weight dropped to 139 last time."
          action={
            <div className="flex items-center gap-2">
              <StreakFlame days={st.shake} />
              <button
                className="btn-primary !min-h-[40px] px-3 text-xs"
                onClick={() => {
                  const def = core.shakes.find((s) =>
                    bi?.phase.type === 'cut' ? s.lean : s.id === 'classic',
                  );
                  if (def) void logShake(def, today);
                }}
              >
                Log
              </button>
            </div>
          }
        />
      ) : (
        <Card className="flex items-center justify-between !py-3">
          <div className="flex items-center gap-3">
            <span
              className={cx(
                'grid h-9 w-9 place-items-center rounded-xl',
                hasShake ? 'bg-ok/15 text-ok' : 'bg-white/5 text-mute',
              )}
            >
              <Icon name={hasShake ? 'check' : 'shake'} size={18} />
            </span>
            <div>
              <div className="text-sm font-semibold">{hasShake ? 'Shake logged' : `Shake due by 11:00`}</div>
              <div className="text-xs text-mute">
                {hasShake
                  ? 'Streak alive — keep it going.'
                  : `${shakeKcal.toLocaleString()} kcal · max 1 big shake/day`}
              </div>
            </div>
          </div>
          <StreakFlame days={st.shake} />
        </Card>
      )}

      <Card className="!py-3.5">
        <WeekStrip core={core} today={today} />
      </Card>

      {install.canInstall && !installDismissed && (
        <Banner
          tone="info"
          icon="install"
          title="Install FORGE"
          body="Full-screen, offline, one tap from your home screen."
          action={
            <div className="flex gap-1">
              <button className="btn-primary !min-h-[36px] px-3 text-xs" onClick={install.install}>
                Install
              </button>
              <button
                className="btn-ghost !min-h-[36px] px-2 text-xs"
                aria-label="Dismiss"
                onClick={() => setKV('installDismissed', true)}
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          }
        />
      )}

      {new Set(core.weights.map((w) => w.date)).size >= 7 &&
        (!lastBackup || diffDays(lastBackup, today) > 14) && (
          <Banner
            tone="warn"
            icon="download"
            title={
              lastBackup ? `Last backup ${diffDays(lastBackup, today)} days ago` : 'Back up your history'
            }
            body="Your history lives only on this device. Export a backup to Files, iCloud or Drive."
            action={
              <Link to="/settings#backup" className="btn-ghost !min-h-[36px] px-3 text-xs">
                Back up
              </Link>
            }
          />
        )}

      <SectionHeader
        title="Today’s mission"
        sub={`${kcalLeft.toLocaleString()} kcal · ${Math.max(0, targets.protein - tot.p)} g protein to go`}
      />
      <Stagger className="space-y-2.5">
        <StaggerItem>
          {training && day ? (
            <Card
              as="button"
              onClick={() => (session ? nav(`/train/run/${session.id}`) : nav('/train?start=1'))}
              className="flex items-center gap-4"
              glow={day.color}
              aria-label={`Workout: ${day.name}`}
            >
              <span
                className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
                style={{ background: `${day.color}22`, color: day.color }}
              >
                <Icon name={day.focus === 'cardio' ? 'run' : 'train'} size={24} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="label">
                  Workout{bi?.isDeload ? ' · deload' : ''}
                  {sick ? ' · skip today' : ''}
                </div>
                <div className="font-display text-lg font-semibold">{day.name}</div>
                <div className="text-xs text-mute">
                  {day.exerciseSlots.length} exercises · {d.planned} working sets
                  {ready.r.suggestLowEnergy && !session ? ' · low-energy mode suggested' : ''}
                </div>
              </div>
              {session?.endedAt ? (
                <span className="chip !border-ok/40 !text-ok">
                  <Icon name="check" size={14} /> Done
                </span>
              ) : (
                <span className="btn-primary !min-h-[40px] px-4 text-xs">{session ? 'Resume' : 'Start'}</span>
              )}
            </Card>
          ) : (
            <Card className="space-y-2">
              <div className="label">Rest day</div>
              <p className="text-sm text-mute">{day?.notes}</p>
              <div className="flex flex-wrap gap-2">
                {(['walk', 'foamRoll', 'stretch'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      haptic(10);
                      void upsertRecovery(today, { [k]: !rec?.[k] });
                    }}
                    className={cx('chip !py-2', rec?.[k] && '!border-ok/40 !bg-ok/15 !text-ok')}
                    aria-pressed={!!rec?.[k]}
                  >
                    {rec?.[k] && <Icon name="check" size={14} />}{' '}
                    {k === 'foamRoll' ? 'Foam roll' : k === 'walk' ? '15–20 min walk' : '15 min stretch'}
                  </button>
                ))}
              </div>
            </Card>
          )}
        </StaggerItem>

        <StaggerItem>
          <Card className="!p-2">
            <ul className="divide-y divide-line">
              {upcomingMeals.map((m) => {
                const done = loggedSlots.has(m.slot);
                return (
                  <li key={m.slot} className="flex items-center gap-3 px-2 py-2">
                    <button
                      className={cx(
                        'grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition active:scale-90',
                        done ? 'border-ok/40 bg-ok/15 text-ok' : 'border-line bg-white/5 text-faint',
                      )}
                      aria-label={done ? `${SLOT_LABEL[m.slot]} logged` : `Log ${m.name}`}
                      disabled={done}
                      onClick={async () => {
                        await logFood({
                          date: today,
                          slot: m.slot,
                          name: m.name,
                          source: 'plan',
                          ...m.scaled,
                        });
                        haptic(15);
                        toast({
                          tone: 'good',
                          title: `${SLOT_LABEL[m.slot]} logged`,
                          body: `${m.scaled.kcal} kcal · ${m.scaled.p} g protein`,
                        });
                      }}
                    >
                      <Icon name="check" size={18} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold">{SLOT_LABEL[m.slot]}</span>
                        <span className="text-[11px] text-faint">{SLOT_TIME[m.slot]}</span>
                      </div>
                      <div className="truncate text-xs text-mute">{m.name}</div>
                    </div>
                    <span className="num text-xs text-mute">{m.scaled.kcal}</span>
                  </li>
                );
              })}
            </ul>
            <Link to="/fuel" className="block px-3 py-2 text-xs font-semibold text-cyan">
              Open Fuel →
            </Link>
          </Card>
        </StaggerItem>

        {dueSupps.length > 0 && (
          <StaggerItem>
            <Card>
              <div className="mb-2 flex items-center justify-between">
                <span className="label">Supplements now</span>
                <Link to="/supplements" className="text-xs text-cyan">
                  All
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {dueSupps.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      haptic(10);
                      void toggleSupplement(today, s.id);
                    }}
                    className={cx('chip !py-2', taken.has(s.id) && '!border-ok/40 !bg-ok/15 !text-ok')}
                    aria-pressed={taken.has(s.id)}
                  >
                    {taken.has(s.id) ? <Icon name="check" size={14} /> : <Icon name="pill" size={14} />}{' '}
                    {s.name}
                    <span className="text-faint">{s.dose}</span>
                  </button>
                ))}
              </div>
            </Card>
          </StaggerItem>
        )}

        <StaggerItem>
          <Card as="button" onClick={() => nav('/recover')} className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-recover/15 text-recover">
              <Icon name="moon" size={20} />
            </span>
            <div className="flex-1">
              <div className="text-sm font-semibold">
                {rec?.sleepH
                  ? `Slept ${rec.sleepH} h · energy ${rec.energy ?? '—'}/10`
                  : 'Log sleep, energy & soreness'}
              </div>
              <div className="text-xs text-mute">
                {nowMin >= 21 * 60 ? 'Wind-down: magnesium, screens off.' : 'Feeds your readiness score.'}
              </div>
            </div>
            <Icon name="chevronR" className="text-faint" />
          </Card>
        </StaggerItem>
      </Stagger>

      {insights.length > 0 && (
        <>
          <SectionHeader
            title="Insights"
            action={
              <Link to="/insights" className="text-xs text-cyan">
                Weekly review →
              </Link>
            }
          />
          <div className="grid gap-2.5 sm:grid-cols-2">
            {insights.map((i) => (
              <motion.div key={i.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <Banner
                  tone={
                    i.tone === 'good'
                      ? 'good'
                      : i.tone === 'bad'
                        ? 'bad'
                        : i.tone === 'warn'
                          ? 'warn'
                          : 'info'
                  }
                  icon={i.tone === 'good' ? 'sparkle' : 'info'}
                  title={i.title}
                  body={i.body}
                  action={
                    i.action && (
                      <Link to={i.action.to} className="whitespace-nowrap text-xs font-semibold text-cyan">
                        {i.action.label}
                      </Link>
                    )
                  }
                />
              </motion.div>
            ))}
          </div>
        </>
      )}

      <SectionHeader
        title="Body"
        action={
          <Link to="/body" className="text-xs text-cyan">
            Details →
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <MetricTile
          label="Trend"
          value={ws.current !== null ? u.toD(ws.current) : null}
          unit={u.unit}
          spark={ws.trend.slice(-21).map((t) => t.trend)}
          color="#4d8dff"
          delta={
            <DeltaChip value={ws.rate14 !== null ? u.toD(ws.rate14) : null} unit={u.unit} suffix="/wk" />
          }
          onClick={() => nav('/body')}
        />
        <MetricTile
          label={`${core.profile.goalWeights.final} lb ETA`}
          value={proj?.weeks ? Math.round(proj.weeks) : null}
          digits={0}
          unit="weeks"
          sub={proj?.date ? `≈ ${fmtKey(proj.date, 'MMM yyyy')}` : 'log weight'}
          onClick={() => nav('/body')}
        />
        <MetricTile
          label="Training streak"
          value={st.training}
          digits={0}
          unit="days"
          sub={`${completed(core.sessions).length} sessions total`}
          onClick={() => nav('/train')}
        />
      </div>
      {bi && (
        <p className="px-1 pb-2 text-center text-[11px] text-faint">
          {PHASE_LABEL[bi.phase.type]} · {targets.kcal.toLocaleString()} kcal · {targets.protein} g protein ·{' '}
          {u.unit === 'kg' ? 'kg' : 'lb'}
        </p>
      )}
      <button className="sr-only" onClick={() => openQuickAdd('menu')}>
        Quick add
      </button>
    </div>
  );
}
