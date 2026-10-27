import { useNavigate } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axis, dateTick, grid, tooltipStyle } from '@/components/charts';
import { Icon } from '@/components/Icon';
import {
  Banner,
  Card,
  PageHeader,
  PageSkeleton,
  Ring,
  SectionHeader,
  Slider,
  Toggle,
  cx,
} from '@/components/ui';
import { emptyRecovery, toggleSupplement, upsertRecovery } from '@/db/actions';
import { addDays, lastNDays } from '@/engine/dates';
import { blockInfo } from '@/engine/phase';
import { recoveryScore } from '@/engine/readiness';
import { useClock, useCore } from '@/hooks/useForge';
import { programDayFor, readinessFor, recoveryAvg, recoveryOn } from '@/lib/derive';
import { haptic } from '@/lib/fx';

export default function Recover() {
  const core = useCore();
  const { today, nowMin } = useClock();
  const nav = useNavigate();
  if (!core) return <PageSkeleton />;
  const rec = recoveryOn(core.recovery, today) ?? emptyRecovery(today);
  const set = (p: Partial<typeof rec>) => void upsertRecovery(today, p);
  const score = recoveryScore(rec);
  const avg7 = recoveryAvg(core.recovery, today);
  const n7 = core.recovery.filter((r) => r.date >= addDays(today, -6)).length;
  const bi = blockInfo(core.phases, today, core.profile.startDate);
  const ready = readinessFor(core, today);
  const day = programDayFor(core, today);
  const hypertrophyToday = day?.focus === 'train';
  const plungesThisWeek = core.recovery.filter((r) => r.date >= addDays(today, -6) && r.coldPlunge).length;
  const mag = core.suppDefs.find((s) => s.id === 'magnesium');
  const magTaken = core.suppLogs.some((l) => l.date === today && l.supplementId === 'magnesium');
  const trend = lastNDays(today, 14).map((d) => ({
    date: d,
    score: (() => {
      const s = recoveryScore(recoveryOn(core.recovery, d));
      return s === null ? null : Math.round(s * 10) / 10;
    })(),
  }));

  return (
    <div>
      <PageHeader title="Recover" sub="Sleep, readiness and the night routine" back={() => nav(-1)} />

      {rec.fever || rec.vomiting ? (
        <div className="mb-3">
          <Banner
            tone="bad"
            icon="warning"
            title="Skip training today"
            body="Fever > 101 °F or vomiting. Rest and hydrate; resume 24 h after symptoms clear."
          />
        </div>
      ) : null}
      {rec.abdominalPain && (
        <div className="mb-3">
          <Banner
            tone="bad"
            icon="warning"
            title="Unexplained abdominal pain — contact a clinician"
            body="Note it in Health → physician notebook."
          />
        </div>
      )}
      {avg7 !== null && avg7 < 6 && n7 >= 3 ? (
        <div className="mb-3">
          <Banner
            tone="warn"
            icon="moon"
            title={`Deload alert · 7-day recovery ${avg7.toFixed(1)}/10`}
            body="Below 6.0 — drop a set per exercise and train at 60–65% this week. Use low-energy mode on bad days."
          />
        </div>
      ) : bi?.isDeload ? (
        <div className="mb-3">
          <Banner
            tone="info"
            icon="info"
            title="Scheduled deload week"
            body={`${bi.phase.name}: volume −20%, loads 60–65%. Applied automatically in the runner.`}
          />
        </div>
      ) : null}

      <Card className="flex items-center gap-5" glow="#00d4ff">
        <Ring
          value={(score ?? 0) / 10}
          size={110}
          stroke={11}
          color="url(#ring-recover)"
          label="Recovery score today"
        >
          <div className="text-center">
            <div className="num text-2xl font-bold">{score?.toFixed(1) ?? '—'}</div>
            <div className="text-[10px] text-mute">/ 10</div>
          </div>
        </Ring>
        <div className="flex-1">
          <div className="label">Readiness</div>
          <div className="num text-3xl font-bold">
            {ready.r.score}
            <span className="ml-2 text-sm font-semibold text-mute">{ready.r.label}</span>
          </div>
          <p className="mt-1 text-xs text-mute">{ready.line}</p>
          <p className="mt-1 text-[11px] text-faint">7-day avg {avg7?.toFixed(1) ?? '—'} / 10</p>
        </div>
      </Card>

      <SectionHeader title="Last night" />
      <Card>
        <Slider
          label="Sleep"
          value={rec.sleepH}
          onChange={(v) => set({ sleepH: v })}
          min={3}
          max={11}
          step={0.25}
          format={(v) => `${v} h`}
          hint={['3 h', '11 h']}
        />
        <Slider
          label="Sleep quality"
          value={rec.sleepQ}
          onChange={(v) => set({ sleepQ: v })}
          hint={['awful', 'perfect']}
        />
        <Slider
          label="Energy"
          value={rec.energy}
          onChange={(v) => set({ energy: v })}
          hint={['drained', 'wired']}
        />
        <Slider
          label="Soreness"
          value={rec.soreness}
          onChange={(v) => set({ soreness: v })}
          hint={['none', 'wrecked']}
        />
        <Slider
          label="Stress"
          value={rec.stress}
          onChange={(v) => set({ stress: v })}
          hint={['calm', 'maxed']}
        />
        <textarea
          className="input mt-2 min-h-[64px] py-2"
          placeholder="Notes — GI symptoms, soreness spots…"
          defaultValue={rec.notes}
          onBlur={(e) => set({ notes: e.target.value })}
          aria-label="Recovery notes"
        />
      </Card>

      <SectionHeader title="Recovery work" />
      <Card className="divide-y divide-line !py-1">
        <Toggle
          checked={rec.coldPlunge}
          onChange={(v) => set({ coldPlunge: v })}
          label="Cold plunge 3–5 min"
          sub={`${plungesThisWeek}/2–3 this week`}
        />
        {rec.coldPlunge && hypertrophyToday && (
          <p className="py-2 text-xs text-warn">
            Heads-up: cold right after a hypertrophy session can blunt growth — keep it ≥ 4–6 h away from
            lifting, or on rest days.
          </p>
        )}
        <Toggle checked={rec.foamRoll} onChange={(v) => set({ foamRoll: v })} label="Foam rolling" />
        <Toggle checked={rec.stretch} onChange={(v) => set({ stretch: v })} label="Stretching 15 min" />
        <Toggle checked={rec.walk} onChange={(v) => set({ walk: v })} label="Walk 15–20 min" />
      </Card>

      <SectionHeader title="Night routine" sub="Wind-down reminder at 21:30" />
      <Card className="space-y-2">
        {mag && (
          <button
            className={cx(
              'flex w-full items-center gap-3 rounded-xl border p-3 text-left',
              magTaken ? 'border-ok/40 bg-ok/10' : 'border-line',
            )}
            onClick={() => {
              haptic(10);
              void toggleSupplement(today, mag.id);
            }}
            aria-pressed={magTaken}
          >
            <Icon name={magTaken ? 'check' : 'pill'} className={magTaken ? 'text-ok' : 'text-mute'} />
            <span className="flex-1 text-sm font-semibold">
              {mag.name} · {mag.dose}
            </span>
          </button>
        )}
        <button
          className={cx(
            'flex w-full items-center gap-3 rounded-xl border p-3 text-left',
            rec.windDown ? 'border-ok/40 bg-ok/10' : 'border-line',
          )}
          onClick={() => set({ windDown: !rec.windDown })}
          aria-pressed={!!rec.windDown}
        >
          <Icon name={rec.windDown ? 'check' : 'moon'} className={rec.windDown ? 'text-ok' : 'text-mute'} />
          <span className="flex-1 text-sm font-semibold">Screens down, lights low, bed by 23:00</span>
        </button>
        {nowMin >= 21 * 60 && !rec.windDown && <p className="text-xs text-cyan">It’s wind-down time.</p>}
      </Card>

      <SectionHeader title="Safety check" sub="Logging these changes today’s guidance" />
      <Card className="divide-y divide-line !py-1">
        <Toggle checked={!!rec.fever} onChange={(v) => set({ fever: v })} label="Fever over 101 °F" />
        <Toggle checked={!!rec.vomiting} onChange={(v) => set({ vomiting: v })} label="Vomiting" />
        <Toggle
          checked={!!rec.abdominalPain}
          onChange={(v) => set({ abdominalPain: v })}
          label="Unexplained abdominal pain"
        />
      </Card>

      <SectionHeader title="14-day trend" />
      <Card className="!p-2">
        <div className="h-44">
          <ResponsiveContainer>
            <LineChart data={trend} margin={{ top: 10, right: 10, left: -24, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="date" tickFormatter={dateTick} {...axis} minTickGap={20} />
              <YAxis {...axis} domain={[1, 10]} />
              <Tooltip {...tooltipStyle} />
              <ReferenceLine y={6} stroke="#f0a030" strokeDasharray="4 4" />
              <Line
                dataKey="score"
                name="Recovery"
                stroke="#00d4ff"
                strokeWidth={2.5}
                connectNulls
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
