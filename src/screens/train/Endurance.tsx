import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axis, dateTick, grid, tooltipStyle } from '@/components/charts';
import { Card, EmptyState, Field, NumberInput, PageHeader, SectionHeader, Slider } from '@/components/ui';
import { addRun } from '@/db/actions';
import { db } from '@/db/db';
import { addDays, fmtKey, startOfWeek } from '@/engine/dates';
import { basePlan, paceSecPerMile } from '@/engine/body';
import { useClock, useSettings } from '@/hooks/useForge';

const fmtPace = (s: number | null) =>
  s === null ? '—' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}/mi`;

export default function Endurance() {
  const nav = useNavigate();
  const settings = useSettings();
  const { today } = useClock();
  const runs = useLiveQuery(() => db.runs.orderBy('date').reverse().toArray());
  const [dist, setDist] = useState<number | null>(3);
  const [mins, setMins] = useState<number | null>(30);
  const [rpe, setRpe] = useState(5);
  if (settings && !settings.endurance) {
    return (
      <div>
        <PageHeader title="Endurance" back={() => nav(-1)} />
        <Card>
          <EmptyState
            icon="run"
            title="Endurance module is off"
            body="Turn it on in Settings to log runs and follow a half-marathon base plan."
            action={
              <button className="btn-primary" onClick={() => nav('/settings')}>
                Open Settings
              </button>
            }
          />
        </Card>
      </div>
    );
  }
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(startOfWeek(today), -7 * (7 - i));
    const end = addDays(start, 6);
    return {
      week: start,
      miles:
        Math.round(
          (runs ?? []).filter((r) => r.date >= start && r.date <= end).reduce((a, r) => a + r.distanceMi, 0) *
            10,
        ) / 10,
    };
  });
  const recentWeekly = Math.max(...weeks.slice(-3).map((w) => w.miles), 6);
  const plan = basePlan(recentWeekly);
  return (
    <div>
      <PageHeader title="Endurance" sub="Half marathon → marathon, built slowly" back={() => nav(-1)} />
      <Card>
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!dist || !mins) return;
            await addRun({
              date: today,
              distanceMi: dist,
              durationSec: Math.round(mins * 60),
              rpe,
              notes: '',
            });
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Distance (mi)">
              <NumberInput value={dist} onChange={setDist} step={0.1} />
            </Field>
            <Field label="Time (min)">
              <NumberInput value={mins} onChange={setMins} step={1} />
            </Field>
          </div>
          <Slider label="RPE" value={rpe} onChange={setRpe} hint={['easy', 'max']} />
          <div className="flex items-center justify-between">
            <span className="text-sm text-mute">
              Pace{' '}
              <span className="num text-ink">
                {fmtPace(dist && mins ? paceSecPerMile(dist, mins * 60) : null)}
              </span>
            </span>
            <button className="btn-primary" type="submit">
              Log run
            </button>
          </div>
        </form>
      </Card>
      <SectionHeader title="Weekly mileage" />
      <Card className="!p-2">
        <div className="h-44">
          <ResponsiveContainer>
            <BarChart data={weeks} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="week" tickFormatter={dateTick} {...axis} />
              <YAxis {...axis} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="miles" fill="#00d4ff" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <SectionHeader
        title="4-week base plan"
        sub="3 easy + 1 long · max +10%/week · every 4th week is a cutback"
      />
      <Card className="!p-0">
        <table className="num w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-faint">
              <th className="px-4 py-2">Week</th>
              <th className="px-4 py-2">Total</th>
              <th className="px-4 py-2">Easy ×3</th>
              <th className="px-4 py-2">Long</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((w) => (
              <tr key={w.week} className="border-t border-line">
                <td className="px-4 py-2.5">
                  {w.week}
                  {w.week % 4 === 0 ? ' ↓' : ''}
                </td>
                <td className="px-4 py-2.5 font-semibold">{w.total} mi</td>
                <td className="px-4 py-2.5">{w.easy[0]} mi</td>
                <td className="px-4 py-2.5">{w.long} mi</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <SectionHeader title="Runs" />
      <div className="space-y-1.5">
        {(runs ?? []).slice(0, 12).map((r) => (
          <Card key={r.id} className="flex justify-between !py-3 text-sm">
            <span>{fmtKey(r.date, 'EEE MMM d')}</span>
            <span className="num text-mute">
              {r.distanceMi} mi · {fmtPace(paceSecPerMile(r.distanceMi, r.durationSec))} · RPE {r.rpe}
            </span>
          </Card>
        ))}
        {runs?.length === 0 && <p className="text-sm text-mute">No runs logged yet.</p>}
      </div>
    </div>
  );
}
