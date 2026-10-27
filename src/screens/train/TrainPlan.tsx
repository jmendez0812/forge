import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import {
  Banner,
  Card,
  EmptyState,
  PageHeader,
  PageSkeleton,
  SectionHeader,
  Sheet,
  Toggle,
  cx,
} from '@/components/ui';
import { saveSession } from '@/db/actions';
import { AB_PROGRESSION_NOTE } from '@/db/seed/program';
import type { ProgramDay } from '@/db/types';
import { addDays, fmtKey, startOfWeek, weekday } from '@/engine/dates';
import { blockInfo } from '@/engine/phase';
import { useClock, useCore, useUnits } from '@/hooks/useForge';
import {
  buildSession,
  completed,
  plannedWorkingSets,
  programDayFor,
  readinessFor,
  sessionVolume,
  type Core,
} from '@/lib/derive';

function StartSheet({
  core,
  day,
  open,
  onClose,
}: {
  core: Core;
  day: ProgramDay;
  open: boolean;
  onClose: () => void;
}) {
  const { today } = useClock();
  const nav = useNavigate();
  const ready = readinessFor(core, today);
  const bi = blockInfo(core.phases, today, core.profile.startDate);
  const recAvgLow = ready.r.band === 'dial';
  const [lowEnergy, setLowEnergy] = useState(recAvgLow);
  const preview = useMemo(
    () =>
      buildSession(day, core.exMap, core.sessions, { date: today, lowEnergy, deload: bi?.isDeload ?? false }),
    [day, core, today, lowEnergy, bi],
  );
  const u = useUnits();
  return (
    <Sheet open={open} onClose={onClose} title={`Start · ${day.name}`}>
      <div className="space-y-3">
        {bi?.isDeload && (
          <Banner
            tone="info"
            icon="info"
            title="Deload week applied"
            body="Last set dropped (−20% volume) and loads at ~62% — same split."
          />
        )}
        {recAvgLow && (
          <Banner
            tone="warn"
            icon="moon"
            title={`Readiness ${ready.r.score} — dial it back`}
            body="Low-energy mode is pre-selected."
          />
        )}
        <Toggle
          checked={lowEnergy}
          onChange={setLowEnergy}
          label="Low-energy mode"
          sub="2 working sets, compounds only, −20% weight (sick/busy protocol)"
        />
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {preview.exerciseOrder.map((id) => {
            const ex = core.exMap.get(id)!;
            const work = preview.sets.filter((s) => s.exerciseId === id && !s.isWarmup);
            const w = work[0]?.weightLb ?? 0;
            return (
              <li key={id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <span className="truncate">{ex.name}</span>
                <span className="num shrink-0 text-xs text-mute">
                  {work.length} × {work[0]?.reps}
                  {ex.unit !== 'reps' ? ` ${ex.unit}` : ''} · {w > 0 ? u.fmt(w) : 'BW'}
                </span>
              </li>
            );
          })}
        </ul>
        <button
          className="btn-primary w-full !min-h-[52px] text-base"
          onClick={async () => {
            const s = buildSession(day, core.exMap, core.sessions, {
              date: today,
              lowEnergy,
              deload: bi?.isDeload ?? false,
            });
            await saveSession(s);
            nav(`/train/run/${s.id}`);
          }}
        >
          <Icon name="play" size={18} /> Start workout
        </button>
      </div>
    </Sheet>
  );
}

export default function TrainPlan() {
  const core = useCore();
  const { today } = useClock();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [preview, setPreview] = useState<string | null>(null);
  const [startOpen, setStartOpen] = useState(false);

  const todayDay = core ? programDayFor(core, today) : undefined;
  const openSession = core?.sessions.find((s) => s.date === today && s.endedAt === null);

  useEffect(() => {
    if (params.get('start') && core) {
      setParams({}, { replace: true });
      if (openSession) nav(`/train/run/${openSession.id}`);
      else if (todayDay && todayDay.focus !== 'rest') setStartOpen(true);
    }
  }, [params, core, openSession, todayDay, nav, setParams]);

  if (!core) return <PageSkeleton />;
  const bi = blockInfo(core.phases, today, core.profile.startDate);
  const weekStart = startOfWeek(today);
  const recent = completed(core.sessions)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 6);
  const doneDates = new Set(completed(core.sessions).map((s) => s.date));

  return (
    <div>
      <PageHeader
        title="Train"
        sub={bi ? `Week ${bi.programWeek} · ${bi.phase.name}${bi.isDeload ? ' · Deload' : ''}` : undefined}
        right={
          <Link to="/train/programs" className="btn-ghost text-xs">
            <Icon name="edit" size={16} /> Programs
          </Link>
        }
      />

      {todayDay && todayDay.focus !== 'rest' && (
        <Card className="mb-4 !p-5" glow={todayDay.color}>
          <div className="label">Today</div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-2xl font-bold">{todayDay.name}</div>
              <div className="text-sm text-mute">
                {todayDay.exerciseSlots.length} exercises ·{' '}
                {plannedWorkingSets(todayDay, bi?.isDeload ?? false)} working sets · ~
                {Math.round(plannedWorkingSets(todayDay, false) * 2.6)} min
              </div>
            </div>
            {openSession ? (
              <button className="btn-primary" onClick={() => nav(`/train/run/${openSession.id}`)}>
                Resume
              </button>
            ) : doneDates.has(today) ? (
              <span className="chip !border-ok/40 !text-ok">
                <Icon name="check" size={14} /> Done
              </span>
            ) : (
              <button className="btn-primary" onClick={() => setStartOpen(true)}>
                <Icon name="play" size={16} /> Start
              </button>
            )}
          </div>
        </Card>
      )}

      <SectionHeader title="This week" sub={AB_PROGRESSION_NOTE} />
      <div className="space-y-2">
        {core.programDays.map((d) => {
          const date = addDays(weekStart, d.weekday - 1);
          const isToday = weekday(today) === d.weekday;
          const open = preview === d.id;
          return (
            <Card key={d.id} className={cx('!p-0 overflow-hidden', isToday && 'ring-1 ring-cyan/40')}>
              <button
                className="flex w-full items-center gap-3 p-3.5 text-left"
                onClick={() => setPreview(open ? null : d.id)}
                aria-expanded={open}
              >
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xs font-bold"
                  style={{ background: `${d.color}22`, color: d.color }}
                >
                  {fmtKey(date, 'EEE')}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{d.name}</div>
                  <div className="text-xs text-mute">
                    {d.focus === 'rest' ? d.notes : `${d.exerciseSlots.length} exercises`}
                  </div>
                </div>
                {doneDates.has(date) && <Icon name="check" className="text-ok" />}
                {isToday && <span className="chip !text-cyan">Today</span>}
                <Icon name="chevronD" className={cx('text-faint transition', open && 'rotate-180')} />
              </button>
              <AnimatePresence initial={false}>
                {open && d.exerciseSlots.length > 0 && (
                  <motion.ul
                    initial={{ height: 0 }}
                    animate={{ height: 'auto' }}
                    exit={{ height: 0 }}
                    className="overflow-hidden border-t border-line"
                  >
                    {d.exerciseSlots.map((s) => {
                      const ex = core.exMap.get(s.exerciseId);
                      return (
                        <li key={s.id}>
                          <Link
                            to={`/train/exercise/${s.exerciseId}`}
                            className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-white/5"
                          >
                            <span>
                              {s.supersetGroup && (
                                <span className="mr-1.5 rounded bg-accent2/20 px-1 text-[10px] font-bold text-accent2">
                                  {s.supersetGroup}
                                </span>
                              )}
                              {ex?.name}
                            </span>
                            <span className="num text-xs text-mute">
                              {s.sets}×{s.repRange[0]}
                              {s.repRange[1] !== s.repRange[0] ? `–${s.repRange[1]}` : ''}
                              {ex?.unit !== 'reps' ? ` ${ex?.unit}` : ''}
                              {s.perSide ? '/side' : ''}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </motion.ul>
                )}
              </AnimatePresence>
            </Card>
          );
        })}
      </div>

      <SectionHeader title="Recent sessions" />
      {recent.length === 0 ? (
        <Card>
          <EmptyState
            icon="train"
            title="No sessions yet"
            body="Start today’s workout — it takes seconds per set."
            action={
              todayDay?.focus !== 'rest' ? (
                <button className="btn-primary" onClick={() => setStartOpen(true)}>
                  Start workout
                </button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {recent.map((s) => {
            const d = core.programDays.find((p) => p.id === s.programDayId);
            const prs = s.sets.filter((x) => x.isPR).length;
            return (
              <Card key={s.id} className="flex items-center justify-between !py-3">
                <div>
                  <div className="text-sm font-semibold">
                    {d?.name ?? 'Workout'}{' '}
                    <span className="text-xs text-faint">· {fmtKey(s.date, 'EEE MMM d')}</span>
                  </div>
                  <div className="num text-xs text-mute">
                    {Math.round(sessionVolume(s)).toLocaleString()} lb volume ·{' '}
                    {s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) : 0} min
                    {s.lowEnergy ? ' · low-energy' : ''}
                    {s.deload ? ' · deload' : ''}
                  </div>
                </div>
                {prs > 0 && (
                  <span className="chip !border-accent/40 !text-accent">
                    <Icon name="trophy" size={14} /> {prs} PR
                  </span>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <SectionHeader title="Library" />
      <div className="grid grid-cols-2 gap-2">
        <Link
          to="/train/exercise/bench-press"
          className="glass flex items-center gap-2 p-3 text-sm font-semibold"
        >
          <Icon name="chart" size={18} className="text-accent" /> Exercise history
        </Link>
        {core.settings.endurance ? (
          <Link to="/train/endurance" className="glass flex items-center gap-2 p-3 text-sm font-semibold">
            <Icon name="run" size={18} className="text-cyan" /> Endurance
          </Link>
        ) : (
          <Link to="/settings" className="glass flex items-center gap-2 p-3 text-sm text-mute">
            <Icon name="run" size={18} /> Enable endurance
          </Link>
        )}
      </div>

      {todayDay && todayDay.focus !== 'rest' && (
        <StartSheet core={core} day={todayDay} open={startOpen} onClose={() => setStartOpen(false)} />
      )}
    </div>
  );
}
