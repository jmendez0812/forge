import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { PhaseTimeline } from '@/components/PhaseTimeline';
import {
  Banner,
  Card,
  Field,
  NumberInput,
  PageHeader,
  PageSkeleton,
  SectionHeader,
  Sheet,
  cx,
} from '@/components/ui';
import { savePhases, setSetting } from '@/db/actions';
import type { Phase } from '@/db/types';
import { adaptiveCalories } from '@/engine/adaptive';
import { addDays, fmtKey, rangeKeys, startOfWeek, weekday, type DateKey } from '@/engine/dates';
import {
  activePhase,
  blockInfo,
  phaseEnd,
  PHASE_LABEL,
  shouldStartCut,
  sortPhases,
  weeklyTable,
} from '@/engine/phase';
import { reflowPhases } from '@/engine/reflow';
import { useClock, useCore } from '@/hooks/useForge';
import { completed, programDayFor, weightStats, type Core } from '@/lib/derive';
import { useUI } from '@/store/ui';

function thanksgiving(year: number): DateKey {
  const nov1 = `${year}-11-01`;
  const first = addDays(nov1, (4 - weekday(nov1) + 7) % 7);
  return addDays(first, 21);
}

export function flexLabel(d: DateKey): string | null {
  const y = Number(d.slice(0, 4));
  if (d === thanksgiving(y)) return 'Thanksgiving';
  const md = d.slice(5);
  if (md >= '12-24' || md <= '01-01') return 'Holiday flex';
  return null;
}

function MonthCalendar({
  core,
  month,
  today,
  onMonth,
}: {
  core: Core;
  month: DateKey;
  today: DateKey;
  onMonth: (m: DateKey) => void;
}) {
  const first = month.slice(0, 8) + '01';
  const gridStart = startOfWeek(first);
  const days = rangeKeys(gridStart, addDays(gridStart, 41));
  const done = new Set(completed(core.sessions).map((s) => s.date));
  const m = Number(first.slice(5, 7));
  const prev = addDays(first, -1).slice(0, 8) + '01';
  const next = addDays(first, 32).slice(0, 8) + '01';
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <button className="btn-ghost h-10 w-10 p-0" onClick={() => onMonth(prev)} aria-label="Previous month">
          <Icon name="chevronL" />
        </button>
        <span className="font-display font-semibold">{fmtKey(first, 'MMMM yyyy')}</span>
        <button className="btn-ghost h-10 w-10 p-0" onClick={() => onMonth(next)} aria-label="Next month">
          <Icon name="chevronR" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-faint">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const inMonth = Number(d.slice(5, 7)) === m;
          const pd = programDayFor(core, d);
          const ph = activePhase(core.phases, d);
          const deload = ph?.type === 'deload';
          const flex = flexLabel(d);
          const lab = d === core.settings.labReminderDate;
          const photo = weekday(d) === core.settings.reminders.photoDay;
          return (
            <div
              key={d}
              title={[pd?.name, deload && 'Deload', flex, lab && 'Lab draw', photo && 'Photo day']
                .filter(Boolean)
                .join(' · ')}
              className={cx(
                'relative flex aspect-square flex-col items-center justify-start rounded-lg p-1 text-[11px]',
                !inMonth && 'opacity-30',
                d === today && 'ring-1 ring-cyan',
                deload && 'bg-cyan/10',
                flex && 'bg-warn/10',
              )}
            >
              <span className={cx('num', d === today && 'font-bold text-cyan')}>{Number(d.slice(8))}</span>
              <div className="mt-auto flex gap-0.5">
                {pd && pd.focus !== 'rest' && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: pd.color, opacity: done.has(d) ? 1 : 0.45 }}
                  />
                )}
                {lab && <span className="text-[8px]">🧪</span>}
                {photo && <span className="text-[8px]">📷</span>}
              </div>
              {done.has(d) && <span className="absolute right-0.5 top-0.5 text-[8px] text-ok">✓</span>}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-mute">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded bg-cyan/30" /> Deload
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded bg-warn/30" /> Flex week (2 sessions + protein + shake)
        </span>
        <span>🧪 Labs</span>
        <span>📷 Photos</span>
      </div>
    </Card>
  );
}

function PhaseEditor({ phase, onSave }: { phase: Phase; onSave: (p: Phase) => void }) {
  const [p, setP] = useState(phase);
  useEffect(() => setP(phase), [phase]);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start">
          <input
            type="date"
            className="input"
            value={p.startDate}
            onChange={(e) => setP({ ...p, startDate: e.target.value })}
          />
        </Field>
        <Field label="End">
          <input
            type="date"
            className="input"
            value={p.endDate ?? ''}
            onChange={(e) => setP({ ...p, endDate: e.target.value || null })}
          />
        </Field>
        <Field label="kcal">
          <NumberInput value={p.kcalTarget} step={50} onChange={(v) => v && setP({ ...p, kcalTarget: v })} />
        </Field>
        <Field label="Protein g">
          <NumberInput value={p.proteinG} step={5} onChange={(v) => v && setP({ ...p, proteinG: v })} />
        </Field>
        <Field label="Carbs g">
          <NumberInput value={p.carbsG} step={5} onChange={(v) => v && setP({ ...p, carbsG: v })} />
        </Field>
        <Field label="Fat g">
          <NumberInput value={p.fatG} step={2} onChange={(v) => v && setP({ ...p, fatG: v })} />
        </Field>
      </div>
      <button className="btn-primary w-full" onClick={() => onSave(p)}>
        Save phase
      </button>
    </div>
  );
}

export default function Plan() {
  const core = useCore();
  const { today } = useClock();
  const toast = useUI((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const [editTimeline, setEditTimeline] = useState(false);
  const [behindOpen, setBehindOpen] = useState(false);
  const [weeks, setWeeks] = useState(2);
  const [month, setMonth] = useState(today);
  const [openPhase, setOpenPhase] = useState<string | null>(null);

  useEffect(() => {
    if (params.get('behind')) {
      setBehindOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const rows = useMemo(
    () =>
      core
        ? weeklyTable(
            core.phases,
            core.profile.startDate,
            core.settings.startWeightLb,
            core.settings.startLifts,
            30,
          )
        : [],
    [core],
  );
  if (!core) return <PageSkeleton />;
  const phases = sortPhases(core.phases);
  const bi = blockInfo(phases, today, core.profile.startDate);
  const ws = weightStats(core.weights, today);
  const phase = bi?.phase;
  const weekKey = startOfWeek(today);
  const decided = core.settings.adaptiveDecisions[weekKey];
  const adapt =
    phase && core.weights.length >= 10
      ? adaptiveCalories({
          weeklyRates: ws.weeklyRates,
          band: phase.weeklyGainTargetLb,
          currentAdjust: phase.kcalAdjust ?? 0,
        })
      : null;
  const reflow = reflowPhases(phases, today, weeks);
  const cutReady = shouldStartCut(ws.current, phase ?? null, core.settings.cutThresholdLb);
  const block3Bulk = phases.find((p) => p.block === 3 && p.type === 'bulk');
  const cutPhase = phases.find((p) => p.type === 'cut');

  const decide = async (choice: 'accepted' | 'declined') => {
    if (choice === 'accepted' && adapt && phase) {
      await savePhases([{ ...phase, kcalAdjust: (phase.kcalAdjust ?? 0) + adapt.delta }]);
      toast({
        tone: 'good',
        title: `${adapt.delta > 0 ? '+' : ''}${adapt.delta} kcal applied`,
        body: `${phase.name} target is now ${phase.kcalTarget + (phase.kcalAdjust ?? 0) + adapt.delta} kcal.`,
      });
    }
    await setSetting('adaptiveDecisions', { ...core.settings.adaptiveDecisions, [weekKey]: choice });
  };

  const startCut = async () => {
    if (!block3Bulk || !cutPhase) return;
    await savePhases([
      { ...block3Bulk, endDate: addDays(today, -1) },
      { ...cutPhase, startDate: today, endDate: addDays(today, 10 * 7 - 1) },
    ]);
    toast({
      tone: 'good',
      title: 'Cut started',
      body: 'Lean shake swapped in, protein 210 g, cardio 4×/week.',
    });
  };

  return (
    <div>
      <PageHeader
        title="Plan"
        sub="Phases are data — edit, drag, or reflow them"
        right={
          <button className="btn-ghost text-xs" onClick={() => setBehindOpen(true)}>
            <Icon name="refresh" size={16} /> I’m behind
          </button>
        }
      />

      {bi && (
        <Card className="!p-5" glow="#e94560">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="label">
                Block {bi.block} · {PHASE_LABEL[bi.phase.type]}
              </div>
              <div className="font-display text-2xl font-bold">{bi.phase.name}</div>
              <div className="text-sm text-mute">
                Week {bi.weekOfBlock} of {bi.totalWeeks} · {bi.phase.notes}
              </div>
            </div>
            <div className="text-right">
              <div className="num text-4xl font-bold grad-text">{bi.daysLeftInBlock}</div>
              <div className="text-xs text-mute">days left in Block {bi.block}</div>
            </div>
          </div>
          <div className="mt-6">
            <PhaseTimeline
              phases={phases}
              today={today}
              editable={editTimeline}
              onBoundaryChange={async (id, newEnd) => {
                const i = phases.findIndex((p) => p.id === id);
                const next = phases[i + 1];
                const upd: Phase[] = [{ ...phases[i], endDate: newEnd }];
                if (next) upd.push({ ...next, startDate: addDays(newEnd, 1) });
                await savePhases(upd);
              }}
            />
          </div>
          <button className="mt-3 text-xs font-semibold text-cyan" onClick={() => setEditTimeline((v) => !v)}>
            {editTimeline ? 'Done editing' : 'Drag-adjust phase boundaries'}
          </button>
        </Card>
      )}

      <div className="mt-3 space-y-2">
        {adapt && !decided && (
          <Banner
            tone="warn"
            icon="fuel"
            title={`Adaptive calories: ${adapt.delta > 0 ? '+' : ''}${adapt.delta} kcal/day`}
            body={adapt.reason}
            action={
              <div className="flex flex-col gap-1">
                <button className="btn-primary !min-h-[36px] px-3 text-xs" onClick={() => decide('accepted')}>
                  Accept
                </button>
                <button className="btn-ghost !min-h-[36px] px-3 text-xs" onClick={() => decide('declined')}>
                  Decline
                </button>
              </div>
            }
          />
        )}
        {cutReady && (
          <Banner
            tone="good"
            icon="sparkle"
            title={`Trend ${ws.current?.toFixed(1)} lb — time to cut?`}
            body="You’ve reached the Block 3 threshold. Start the cut to reveal abs (10–12% BF target)."
            action={
              <button className="btn-primary !min-h-[36px] px-3 text-xs" onClick={startCut}>
                Start cut
              </button>
            }
          />
        )}
      </div>

      <SectionHeader title="Phases" sub="Tap to edit dates and targets" />
      <div className="space-y-2">
        {phases.map((p) => {
          const active = p.id === phase?.id;
          return (
            <Card key={p.id} className={cx('!p-0', active && 'ring-1 ring-accent/50')}>
              <button
                className="flex w-full items-center justify-between gap-2 p-3.5 text-left"
                onClick={() => setOpenPhase(openPhase === p.id ? null : p.id)}
                aria-expanded={openPhase === p.id}
              >
                <div>
                  <div className="text-sm font-semibold">
                    {p.name} {active && <span className="chip ml-1 !py-0 !text-accent">now</span>}
                  </div>
                  <div className="text-xs text-mute">
                    {fmtKey(p.startDate)} – {fmtKey(phaseEnd(p, phases), 'MMM d, yyyy')} ·{' '}
                    {PHASE_LABEL[p.type]}
                  </div>
                </div>
                <div className="num text-right text-xs">
                  <div className="font-semibold">
                    {(p.kcalTarget + (p.kcalAdjust ?? 0)).toLocaleString()} kcal
                  </div>
                  <div className="text-mute">
                    {p.proteinG}P {p.carbsG}C {p.fatG}F
                  </div>
                </div>
              </button>
              {openPhase === p.id && (
                <div className="border-t border-line p-3.5">
                  <p className="mb-2 text-xs text-mute">{p.notes}</p>
                  <PhaseEditor
                    phase={p}
                    onSave={async (np) => {
                      await savePhases([np]);
                      toast({ tone: 'good', title: 'Phase saved' });
                      setOpenPhase(null);
                    }}
                  />
                  {p.type === 'cut' && block3Bulk && today < p.startDate && (
                    <button className="btn-ghost mt-2 w-full" onClick={startCut}>
                      Start cut now (by choice)
                    </button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <SectionHeader title="Calendar" />
      <MonthCalendar core={core} month={month} today={today} onMonth={setMonth} />

      <SectionHeader
        title="Week by week"
        sub={`Weight target accumulates each phase’s gain band; start ${core.settings.startWeightLb} lb`}
      />
      <Card className="!p-0 overflow-x-auto">
        <table className="num w-full min-w-[620px] text-xs">
          <thead>
            <tr className="text-left text-faint">
              {['Wk', 'Dates', 'Phase', 'kcal', 'Volume', 'Intensity', 'Bench/Squat/DL', 'Target'].map(
                (h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const current = r.start <= today && today <= r.end;
              return (
                <tr
                  key={r.week}
                  className={cx('border-t border-line', current && 'bg-accent/10', r.deload && 'text-cyan')}
                >
                  <td className="px-3 py-2 font-semibold">
                    {r.week}
                    {r.deload ? ' ⚑' : ''}
                  </td>
                  <td className="px-3 py-2">{fmtKey(r.start)}</td>
                  <td className="px-3 py-2 font-sans">{r.phase.name}</td>
                  <td className="px-3 py-2">{r.kcal}</td>
                  <td className="px-3 py-2 font-sans">{r.volume}</td>
                  <td className="px-3 py-2 font-sans">{r.intensity}</td>
                  <td className="px-3 py-2">
                    {r.lifts.bench}/{r.lifts.squat}/{r.lifts.deadlift}
                  </td>
                  <td className="px-3 py-2 font-semibold">{r.targetLb}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Sheet open={behindOpen} onClose={() => setBehindOpen(false)} title="I’m behind — reflow the plan">
        <div className="space-y-3">
          <p className="text-sm text-mute">
            Push the current phase’s end and every later phase forward. History is never deleted; weekly
            targets recompute.
          </p>
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((w) => (
              <button
                key={w}
                className={cx('btn-ghost flex-1', weeks === w && '!border-accent2 !bg-accent2/20')}
                onClick={() => setWeeks(w)}
              >
                +{w} wk
              </button>
            ))}
          </div>
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-2xl border border-line p-2">
            {reflow.diff.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2 px-1 py-1 text-xs">
                <span className="font-semibold">{d.name}</span>
                <span className="num text-mute">
                  <span className="line-through opacity-60">
                    {fmtKey(d.from[0])}–{d.from[1] ? fmtKey(d.from[1]) : '…'}
                  </span>{' '}
                  →{' '}
                  <span className="text-ink">
                    {fmtKey(d.to[0])}–{d.to[1] ? fmtKey(d.to[1]) : '…'}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <button
            className="btn-primary w-full"
            onClick={async () => {
              await savePhases(reflow.phases);
              setBehindOpen(false);
              toast({
                tone: 'good',
                title: `Plan shifted ${weeks} week${weeks > 1 ? 's' : ''}`,
                body: 'Targets recomputed. No history touched.',
              });
            }}
          >
            Apply +{weeks} week{weeks > 1 ? 's' : ''}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
