import { AnimatePresence, motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Card, EmptyState, PageSkeleton, Sheet, Stepper, Toggle, cx } from '@/components/ui';
import { discardSession, finishSession, saveSession, updateSet } from '@/db/actions';
import { db } from '@/db/db';
import type { Exercise, SetLog, WorkoutSession } from '@/db/types';
import { platesPerSide, warmupRamp } from '@/engine/progression';
import { detectPR } from '@/engine/strength';
import { useCore, useUnits } from '@/hooks/useForge';
import {
  buildSession,
  histSets,
  planExerciseSets,
  sessionHistory,
  sessionVolume,
  type Core,
} from '@/lib/derive';
import { confetti, haptic } from '@/lib/fx';
import { useUI } from '@/store/ui';

function useElapsed(start: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - start) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const RPE_CYCLE: (number | null)[] = [null, 7, 8, 9, 10];

function SetRow({
  set,
  n,
  ex,
  onPatch,
  onCheck,
}: {
  set: SetLog;
  n: number;
  ex: Exercise;
  onPatch: (p: Partial<SetLog>) => void;
  onCheck: (cur: { weightLb: number; reps: number }) => void;
}) {
  const u = useUnits();
  // Optimistic local values so rapid taps never read a stale DB value.
  const [w, setW] = useState(set.weightLb);
  const [r, setR] = useState(set.reps);
  useEffect(() => setW(set.weightLb), [set.weightLb]);
  useEffect(() => setR(set.reps), [set.reps]);
  const wStep = ex.equipment === 'barbell' ? 5 : 2.5;
  // Ignore an accidental double-tap that would immediately undo the set.
  const lastTap = useRef(0);
  const bw = ex.equipment === 'bodyweight';
  const timed = ex.unit !== 'reps';
  const plates = ex.equipment === 'barbell' && w >= 45 ? platesPerSide(w) : null;
  return (
    <motion.li
      layout
      className={cx(
        'rounded-2xl border p-2.5 transition',
        set.completed ? 'border-ok/30 bg-ok/[0.07]' : 'border-line bg-white/[0.03]',
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cx(
            'num grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold',
            set.isWarmup ? 'bg-cyan/15 text-cyan' : 'bg-white/5 text-mute',
          )}
        >
          {set.isWarmup ? 'W' : n}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          {ex.equipment !== 'cardio' && (
            <Stepper
              value={w}
              step={wStep}
              onChange={(v) => {
                setW(v);
                onPatch({ weightLb: v });
              }}
              label={`Set ${n} weight`}
              format={(v) => (bw ? (v ? `+${u.toD(v).toFixed(0)}` : 'BW') : u.toD(v).toFixed(v % 1 ? 1 : 0))}
            />
          )}
          <Stepper
            value={r}
            step={timed ? (ex.unit === 'sec' ? 5 : 1) : 1}
            onChange={(v) => {
              setR(v);
              onPatch({ reps: v });
            }}
            label={`Set ${n} ${timed ? ex.unit : 'reps'}`}
            format={(v) => (timed ? `${v}${ex.unit === 'sec' ? 's' : 'm'}` : `×${v}`)}
          />
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1">
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => {
              if (Date.now() - lastTap.current < 400) return;
              lastTap.current = Date.now();
              onCheck({ weightLb: w, reps: r });
            }}
            aria-label={set.completed ? `Undo set ${n}` : `Complete set ${n}`}
            aria-pressed={set.completed}
            className={cx(
              'relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl transition',
              set.completed ? 'text-white' : 'border border-line bg-white/5 text-faint',
            )}
            style={
              set.completed
                ? {
                    background: 'linear-gradient(135deg,#39c77a,#00d4ff)',
                    boxShadow: '0 0 calc(18px * var(--glow)) rgba(57,199,122,.5)',
                  }
                : undefined
            }
          >
            <AnimatePresence mode="wait">
              <motion.span
                key={String(set.completed)}
                initial={{ scale: 0.3, rotate: -40, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 600, damping: 18 }}
              >
                <Icon name="check" size={22} strokeWidth={2.6} />
              </motion.span>
            </AnimatePresence>
          </motion.button>
          {!set.isWarmup && (
            <button
              className={cx(
                'num h-11 w-12 rounded-xl text-[11px] font-bold',
                set.rpe ? 'bg-accent2/25 text-ink' : 'bg-white/5 text-faint',
              )}
              aria-label={`RPE ${set.rpe ?? 'not set'}, tap to change`}
              onClick={() => onPatch({ rpe: RPE_CYCLE[(RPE_CYCLE.indexOf(set.rpe) + 1) % RPE_CYCLE.length] })}
            >
              {set.rpe ? `@${set.rpe}` : 'RPE'}
            </button>
          )}
        </div>
      </div>
      {(plates?.length || set.isPR) && (
        <div className="mt-1 flex items-center gap-2 pl-10 text-[10px] text-faint">
          {plates && plates.length > 0 && <span className="num">per side: {plates.join(' + ')}</span>}
          {set.isPR && (
            <span className="rounded bg-accent/20 px-1.5 py-0.5 font-bold text-accent">NEW PR</span>
          )}
        </div>
      )}
    </motion.li>
  );
}

function FinishSheet({
  session,
  core,
  open,
  onClose,
}: {
  session: WorkoutSession;
  core: Core;
  open: boolean;
  onClose: () => void;
}) {
  const nav = useNavigate();
  const toast = useUI((s) => s.toast);
  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const done = session.sets.filter((s) => s.completed && !s.isWarmup);
  const prs = done.filter((s) => s.isPR);
  const mins = Math.round((Date.now() - session.startedAt) / 60000);
  const u = useUnits();
  return (
    <Sheet open={open} onClose={onClose} title="Finish workout">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="glass p-3">
            <div className="label">Volume</div>
            <div className="num text-lg font-bold">
              {Math.round(u.toD(sessionVolume(session))).toLocaleString()}
            </div>
            <div className="text-[10px] text-faint">{u.unit}</div>
          </div>
          <div className="glass p-3">
            <div className="label">Sets</div>
            <div className="num text-lg font-bold">{done.length}</div>
            <div className="text-[10px] text-faint">working</div>
          </div>
          <div className="glass p-3">
            <div className="label">Time</div>
            <div className="num text-lg font-bold">{mins}</div>
            <div className="text-[10px] text-faint">min</div>
          </div>
        </div>
        {prs.length > 0 && (
          <div className="glass space-y-1 p-3">
            <div className="label text-accent">Personal records</div>
            {prs.map((p) => (
              <div key={p.id} className="flex justify-between text-sm">
                <span>{core.exMap.get(p.exerciseId)?.name}</span>
                <span className="num">
                  {u.fmt(p.weightLb)} × {p.reps}
                </span>
              </div>
            ))}
          </div>
        )}
        <div>
          <div className="label mb-2">How did it feel?</div>
          <div className="flex justify-between gap-1.5" role="radiogroup" aria-label="Session rating">
            {['😵', '😕', '😐', '🙂', '🔥'].map((e, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={rating === i + 1}
                aria-label={`${i + 1} of 5`}
                onClick={() => setRating(i + 1)}
                className={cx(
                  'h-14 flex-1 rounded-2xl border text-2xl transition',
                  rating === i + 1 ? 'scale-105 border-accent2 bg-accent2/20' : 'border-line bg-white/5',
                )}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
        <textarea
          className="input min-h-[70px] py-2"
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-label="Session notes"
        />
        <button
          className="btn-primary w-full !min-h-[52px]"
          onClick={async () => {
            await finishSession(session.id, rating, notes);
            useUI.getState().stopRest();
            if (prs.length) confetti();
            toast({
              tone: 'good',
              title: 'Workout saved',
              body: `${done.length} sets · ${prs.length} PR${prs.length === 1 ? '' : 's'}`,
            });
            nav('/train');
          }}
        >
          Save workout
        </button>
        <button
          className="w-full text-center text-xs text-faint hover:text-bad"
          onClick={async () => {
            if (confirm('Discard this workout? Logged sets will be lost.')) {
              await discardSession(session.id);
              nav('/train');
            }
          }}
        >
          Discard workout
        </button>
      </div>
    </Sheet>
  );
}

export default function Runner() {
  const { id = '' } = useParams();
  const core = useCore();
  const session = useLiveQuery(() => db.sessions.get(id), [id]);
  const nav = useNavigate();
  const { startRest, celebrate } = useUI();
  const [idx, setIdx] = useState(0);
  const advanceTimer = useRef<number | undefined>(undefined);
  /** Manual navigation cancels any pending auto-advance (prevents a double jump). */
  const go = (i: number) => {
    window.clearTimeout(advanceTimer.current);
    setIdx(i);
  };
  const autoAdvance = (i: number) => {
    window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => setIdx(i), 600);
  };
  const [showWarm, setShowWarm] = useState(false);
  const [showCues, setShowCues] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const elapsed = useElapsed(session?.startedAt ?? Date.now());
  const u = useUnits();

  const day = core && session ? core.programDays.find((d) => d.id === session.programDayId) : undefined;
  const exId = session?.exerciseOrder[idx];
  const ex = exId ? core?.exMap.get(exId) : undefined;
  const slot =
    day && session && exId ? day.exerciseSlots.find((s) => s.id === session.slotOf[exId]) : undefined;

  const groupOf = useMemo(() => {
    const m = new Map<string, string | undefined>();
    if (day && session)
      for (const e of session.exerciseOrder)
        m.set(e, day.exerciseSlots.find((s) => s.id === session.slotOf[e])?.supersetGroup);
    return m;
  }, [day, session]);

  if (session === undefined || !core) return <PageSkeleton />;
  if (!session)
    return (
      <EmptyState
        icon="train"
        title="Workout not found"
        body="It may have been discarded."
        action={
          <button className="btn-primary" onClick={() => nav('/train')}>
            Back to Train
          </button>
        }
      />
    );

  const sets = session.sets.filter((s) => s.exerciseId === exId);
  const sugg =
    ex && slot
      ? planExerciseSets(
          ex,
          slot,
          core.sessions,
          { lowEnergy: session.lowEnergy, deload: session.deload },
          session.id,
        )?.suggestion
      : undefined;
  const warm = sets.filter((s) => s.isWarmup);
  const work = sets.filter((s) => !s.isWarmup);
  const last = exId ? sessionHistory(exId, core.sessions, session.id)[0] : undefined;
  const totalWork = session.sets.filter((s) => !s.isWarmup).length;
  const doneWork = session.sets.filter((s) => !s.isWarmup && s.completed).length;

  const patch = async (set: SetLog, p: Partial<SetLog>) => {
    await updateSet(session.id, set.id, p);
    // Weight changes carry forward to later, unfinished working sets of the same exercise.
    if (p.weightLb !== undefined && !set.isWarmup) {
      for (const s of work)
        if (s.setIndex > set.setIndex && !s.completed)
          await updateSet(session.id, s.id, { weightLb: p.weightLb });
    }
  };

  const check = async (row: SetLog, cur?: { weightLb: number; reps: number }) => {
    if (!ex || !exId) return;
    const set = cur ? { ...row, ...cur } : row;
    if (set.completed) {
      await updateSet(session.id, set.id, { completed: false, isPR: false });
      return;
    }
    const prior = [
      ...histSets(exId, core.sessions, session.id),
      ...work.filter((s) => s.completed && s.id !== set.id).map((s) => ({ ...s, date: session.date })),
    ];
    const pr = set.isWarmup ? { isPR: false, label: '' } : detectPR(set, prior);
    await updateSet(session.id, set.id, {
      completed: true,
      isPR: pr.isPR,
      weightLb: set.weightLb,
      reps: set.reps,
    });
    haptic(25);
    if (pr.isPR) celebrate(`${ex.name} · ${u.fmt(set.weightLb)} × ${set.reps} · ${pr.label}`);
    if (set.isWarmup) return;

    const group = groupOf.get(exId);
    const partners = group ? session.exerciseOrder.filter((e) => groupOf.get(e) === group) : [exId];
    const pos = partners.indexOf(exId);
    if (group && pos < partners.length - 1) {
      go(session.exerciseOrder.indexOf(partners[pos + 1]));
      return;
    }
    const remaining = work.filter((s) => !s.completed && s.id !== set.id).length;
    const nextIdx = idx + 1 < session.exerciseOrder.length ? idx + 1 : idx;
    const nextName = remaining
      ? `${ex.name} · set ${set.setIndex + 2}`
      : (core.exMap.get(session.exerciseOrder[nextIdx])?.name ?? 'Next');
    startRest(slot?.restSec ?? 90, group ? `Superset ${group}` : nextName);
    if (group && partners.length > 1) {
      const firstWithWork = partners.find((e) =>
        session.sets.some((s) => s.exerciseId === e && !s.isWarmup && !s.completed && s.id !== set.id),
      );
      const after = session.exerciseOrder.indexOf(partners[partners.length - 1]) + 1;
      if (firstWithWork) go(session.exerciseOrder.indexOf(firstWithWork));
      else if (after < session.exerciseOrder.length) autoAdvance(after);
    } else if (!remaining && nextIdx !== idx) {
      autoAdvance(nextIdx);
    }
  };

  const addSet = async () => {
    const base = work[work.length - 1];
    if (!base || !exId) return;
    await saveSession({
      ...session,
      sets: [
        ...session.sets,
        {
          ...base,
          id: `set-${Date.now()}`,
          setIndex: base.setIndex + 1,
          completed: false,
          isPR: false,
          rpe: null,
        },
      ],
    });
  };
  const removeSet = async () => {
    const lastOpen = [...work].reverse().find((s) => !s.completed);
    if (!lastOpen) return;
    await saveSession({ ...session, sets: session.sets.filter((s) => s.id !== lastOpen.id) });
  };

  const toggleLowEnergy = async (on: boolean) => {
    if (!day) return;
    const fresh = buildSession(
      day,
      core.exMap,
      core.sessions.filter((s) => s.id !== session.id),
      { date: session.date, lowEnergy: on, deload: session.deload },
    );
    const touched = new Set(session.sets.filter((s) => s.completed).map((s) => s.exerciseId));
    const keep = session.sets.filter((s) => touched.has(s.exerciseId));
    const order = [
      ...new Set([
        ...session.exerciseOrder.filter((e) => touched.has(e) || fresh.exerciseOrder.includes(e)),
        ...fresh.exerciseOrder,
      ]),
    ];
    const add = fresh.sets.filter((s) => !touched.has(s.exerciseId));
    await saveSession({
      ...session,
      lowEnergy: on,
      exerciseOrder: order,
      slotOf: { ...fresh.slotOf, ...session.slotOf },
      sets: [...keep, ...add],
    });
    go(0);
  };

  const swapTo = async (newEx: Exercise) => {
    if (!exId || !slot) return;
    const planned = planExerciseSets(
      newEx,
      { ...slot, startWeight: Math.round(((work[0]?.weightLb ?? slot.startWeight) * 0.8) / 5) * 5 },
      core.sessions,
      { lowEnergy: session.lowEnergy, deload: session.deload },
      session.id,
    );
    if (!planned) return;
    const order = session.exerciseOrder.map((e) => (e === exId ? newEx.id : e));
    const slotOf = { ...session.slotOf, [newEx.id]: session.slotOf[exId] };
    await saveSession({
      ...session,
      exerciseOrder: order,
      slotOf,
      sets: [...session.sets.filter((s) => s.exerciseId !== exId), ...planned.sets],
    });
    setSwapOpen(false);
  };

  const alternatives = ex
    ? core.exercises.filter(
        (x) =>
          x.id !== ex.id &&
          !session.exerciseOrder.includes(x.id) &&
          x.primaryMuscles.some((m) => ex.primaryMuscles.includes(m)) &&
          core.settings.equipment.includes(x.equipment),
      )
    : [];

  return (
    <div className="pt-2">
      <header className="sticky top-0 z-20 -mx-4 mb-3 border-b border-line bg-bg/80 px-4 pb-3 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <button
            className="btn-ghost h-11 w-11 p-0"
            onClick={() => nav('/train')}
            aria-label="Leave runner (workout stays open)"
          >
            <Icon name="chevronL" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate font-display font-semibold">
              {day?.name ?? 'Workout'}
              {session.deload ? ' · Deload' : ''}
            </div>
            <div className="num text-xs text-mute">
              {elapsed} · {doneWork}/{totalWork} sets
            </div>
          </div>
          <button className="btn-primary !min-h-[40px] px-4 text-xs" onClick={() => setFinishOpen(true)}>
            Finish
          </button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/5">
          <motion.div
            className="h-full"
            style={{ background: 'var(--grad)' }}
            animate={{ width: `${totalWork ? (doneWork / totalWork) * 100 : 0}%` }}
          />
        </div>
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          {session.exerciseOrder.map((e, i) => {
            const w = session.sets.filter((s) => s.exerciseId === e && !s.isWarmup);
            const done = w.length > 0 && w.every((s) => s.completed);
            return (
              <button
                key={e}
                onClick={() => go(i)}
                className={cx(
                  'chip shrink-0 !py-1.5',
                  i === idx && '!border-accent2 !bg-accent2/20 !text-ink',
                  done && '!text-ok',
                )}
                aria-current={i === idx}
              >
                {done && <Icon name="check" size={12} />}
                {groupOf.get(e) && <span className="font-bold text-accent2">{groupOf.get(e)}</span>}
                {core.exMap.get(e)?.name.split(' ').slice(0, 2).join(' ')}
              </button>
            );
          })}
        </div>
      </header>

      <div className="mb-3">
        <Toggle
          checked={session.lowEnergy}
          onChange={toggleLowEnergy}
          label="Low-energy mode"
          sub="2 sets · compounds only · −20%"
        />
      </div>

      {ex && (
        <AnimatePresence mode="wait">
          <motion.div
            key={ex.id}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.x < -90 && idx < session.exerciseOrder.length - 1) go(idx + 1);
              if (info.offset.x > 90 && idx > 0) go(idx - 1);
            }}
          >
            <Card className="!p-3 sm:!p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="label">
                    {idx + 1} / {session.exerciseOrder.length}
                    {slot?.supersetGroup && (
                      <span className="text-accent2"> · Superset {slot.supersetGroup}</span>
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-bold leading-tight">{ex.name}</h2>
                  <div className="mt-0.5 text-sm text-mute">
                    Target {work.length} ×{' '}
                    {slot
                      ? `${slot.repRange[0]}${slot.repRange[1] !== slot.repRange[0] ? `–${slot.repRange[1]}` : ''}`
                      : '—'}
                    {ex.unit !== 'reps' ? ` ${ex.unit}` : ''}
                    {slot?.perSide ? ' / side' : ''} · rest{' '}
                    {Math.round(((slot?.restSec ?? 90) / 60) * 10) / 10} min · 2–3 s eccentric
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    className="btn-ghost h-11 w-11 p-0"
                    onClick={() => setShowCues((v) => !v)}
                    aria-label="Form cues"
                    aria-expanded={showCues}
                  >
                    <Icon name="info" size={18} />
                  </button>
                  <button
                    className="btn-ghost h-11 w-11 p-0"
                    onClick={() => setSwapOpen(true)}
                    disabled={work.some((s) => s.completed)}
                    aria-label="Swap exercise"
                  >
                    <Icon name="swap" size={18} />
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {showCues && (
                  <motion.ul
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mt-2 list-disc space-y-0.5 overflow-hidden pl-5 text-sm text-mute"
                  >
                    {ex.cues.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>

              <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                <span className="chip">
                  Last:{' '}
                  {last
                    ? last.sets
                        .filter((s) => !s.isWarmup && s.completed)
                        .map((s) => `${s.weightLb ? u.toD(s.weightLb).toFixed(0) : 'BW'}×${s.reps}`)
                        .join(', ')
                    : 'first time'}
                </span>
                {sugg && (
                  <span className="chip !border-cyan/30 !text-cyan">
                    <Icon name="bolt" size={12} /> Suggested {sugg.weight ? u.fmt(sugg.weight) : 'BW'} ×{' '}
                    {sugg.repGoal}
                    {session.lowEnergy ? ' (−20%)' : session.deload ? ' (deload)' : ''}
                  </span>
                )}
              </div>
              {sugg && <p className="mt-1.5 text-xs text-mute">{sugg.reason}</p>}

              {warm.length > 0 || (ex.isCompound && work[0]?.weightLb) ? (
                <div className="mt-3">
                  <button
                    className="flex w-full items-center justify-between rounded-xl px-1 py-2 text-left text-sm font-semibold text-mute"
                    onClick={() => setShowWarm((v) => !v)}
                    aria-expanded={showWarm}
                  >
                    <span>
                      Warm-up ramp · {warm.length || warmupRamp(work[0]?.weightLb ?? 0, ex.equipment).length}{' '}
                      sets (50/70/85%)
                    </span>
                    <Icon name="chevronD" className={cx('transition', showWarm && 'rotate-180')} />
                  </button>
                  <AnimatePresence>
                    {showWarm && (
                      <motion.ul
                        initial={{ height: 0 }}
                        animate={{ height: 'auto' }}
                        exit={{ height: 0 }}
                        className="space-y-1.5 overflow-hidden"
                      >
                        {warm.map((s, i) => (
                          <SetRow
                            key={s.id}
                            set={s}
                            n={i + 1}
                            ex={ex}
                            onPatch={(p) => patch(s, p)}
                            onCheck={(cur) => check(s, cur)}
                          />
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              ) : null}

              <ul className="mt-3 space-y-1.5">
                {work.map((s, i) => (
                  <SetRow
                    key={s.id}
                    set={s}
                    n={i + 1}
                    ex={ex}
                    onPatch={(p) => patch(s, p)}
                    onCheck={(cur) => check(s, cur)}
                  />
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <button className="btn-ghost flex-1 text-xs" onClick={addSet}>
                  <Icon name="plus" size={16} /> Add set
                </button>
                <button className="btn-ghost flex-1 text-xs" onClick={removeSet}>
                  <Icon name="minus" size={16} /> Remove set
                </button>
              </div>
            </Card>
          </motion.div>
        </AnimatePresence>
      )}

      <div className="mt-3 flex gap-2">
        <button className="btn-ghost flex-1" disabled={idx === 0} onClick={() => go(idx - 1)}>
          <Icon name="chevronL" /> Prev
        </button>
        {idx < session.exerciseOrder.length - 1 ? (
          <button className="btn-ghost flex-1" onClick={() => go(idx + 1)}>
            Next <Icon name="chevronR" />
          </button>
        ) : (
          <button className="btn-primary flex-1" onClick={() => setFinishOpen(true)}>
            Finish <Icon name="check" />
          </button>
        )}
      </div>

      <Sheet open={swapOpen} onClose={() => setSwapOpen(false)} title={`Swap ${ex?.name ?? ''}`}>
        <p className="mb-3 text-xs text-mute">
          Same primary muscle, filtered to your equipment. Starting weight is a conservative estimate.
        </p>
        <ul className="space-y-1.5">
          {alternatives.map((a) => (
            <li key={a.id}>
              <button
                className="glass flex w-full items-center justify-between p-3 text-left"
                onClick={() => swapTo(a)}
              >
                <span>
                  <span className="block text-sm font-semibold">{a.name}</span>
                  <span className="text-xs text-mute">
                    {a.equipment} · {a.primaryMuscles.join(', ')}
                  </span>
                </span>
                <Icon name="swap" size={16} className="text-faint" />
              </button>
            </li>
          ))}
          {!alternatives.length && (
            <li className="text-sm text-mute">No alternatives with your equipment.</li>
          )}
        </ul>
      </Sheet>
      <FinishSheet session={session} core={core} open={finishOpen} onClose={() => setFinishOpen(false)} />
    </div>
  );
}
