import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axis, dateTick, grid, tooltipStyle } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { Card, EmptyState, PageHeader, PageSkeleton, SectionHeader } from '@/components/ui';
import { fmtKey } from '@/engine/dates';
import { prTable } from '@/engine/strength';
import { useCore, useUnits } from '@/hooks/useForge';
import { bestE1rmByDate, histSets } from '@/lib/derive';

export default function ExerciseDetail() {
  const { id = '' } = useParams();
  const core = useCore();
  const nav = useNavigate();
  const u = useUnits();
  const [q, setQ] = useState('');
  const ex = core?.exMap.get(id);
  const data = useMemo(
    () =>
      core
        ? bestE1rmByDate(id, core.sessions).map((d) => ({
            ...d,
            e1rm: Math.round(u.toD(d.e1rm)),
            volume: Math.round(u.toD(d.volume)),
          }))
        : [],
    [core, id, u],
  );
  const prs = useMemo(() => (core ? prTable(histSets(id, core.sessions)) : null), [core, id]);
  if (!core) return <PageSkeleton />;
  const list = core.exercises
    .filter((e) => e.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <PageHeader
        title={ex?.name ?? 'Exercise'}
        sub={
          ex
            ? `${ex.primaryMuscles.join(', ')} · ${ex.equipment}${ex.isCompound ? ' · compound' : ''}`
            : undefined
        }
        back={() => nav(-1)}
      />
      {ex && (
        <>
          <Card>
            <div className="label mb-2">Form cues</div>
            <ul className="space-y-1.5 text-sm">
              {ex.cues.map((c) => (
                <li key={c} className="flex gap-2">
                  <Icon name="check" size={16} className="mt-0.5 shrink-0 text-ok" />
                  {c}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="chip">
                Default {ex.defaultRepRange[0]}–{ex.defaultRepRange[1]} {ex.unit}
              </span>
              <span className="chip">+{ex.increment} lb steps</span>
              {ex.secondary.length > 0 && <span className="chip">Also: {ex.secondary.join(', ')}</span>}
            </div>
          </Card>

          <SectionHeader title="History" sub="Best e1RM per session (line) · volume (bars)" />
          <Card className="!p-2">
            {data.length === 0 ? (
              <EmptyState
                icon="chart"
                title="No sessions yet"
                body="Log this exercise in a workout and the e1RM trend appears here."
              />
            ) : (
              <div className="h-56" role="img" aria-label={`${ex.name} e1RM history chart`}>
                <ResponsiveContainer>
                  <ComposedChart data={data} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid {...grid} />
                    <XAxis dataKey="date" tickFormatter={dateTick} {...axis} />
                    <YAxis yAxisId="e" {...axis} domain={['auto', 'auto']} />
                    <YAxis yAxisId="v" orientation="right" hide />
                    <Tooltip {...tooltipStyle} labelFormatter={(l) => fmtKey(String(l), 'EEE MMM d')} />
                    <Bar
                      yAxisId="v"
                      dataKey="volume"
                      name={`Volume (${u.unit})`}
                      fill="rgba(127,119,221,.3)"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="e"
                      dataKey="e1rm"
                      name={`e1RM (${u.unit})`}
                      stroke="#e94560"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#e94560' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <SectionHeader title="Personal records" />
          <Card className="!p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-faint">
                  <th className="px-4 py-2 font-medium">Reps</th>
                  <th className="px-4 py-2 font-medium">Best</th>
                  <th className="px-4 py-2 font-medium">e1RM</th>
                  <th className="px-4 py-2 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="num">
                {[1, 3, 5, 8, 10].map((n) => {
                  const r = prs?.byReps.get(n);
                  return (
                    <tr key={n} className="border-t border-line">
                      <td className="px-4 py-2.5">{n}RM</td>
                      <td className="px-4 py-2.5 font-semibold">
                        {r ? `${u.fmt(r.weight)} × ${r.reps}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-mute">{r ? Math.round(u.toD(r.e1rm)) : '—'}</td>
                      <td className="px-4 py-2.5 text-mute">{r ? fmtKey(r.date) : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <SectionHeader title="Exercise library" sub={`${core.exercises.length} exercises`} />
      <input
        className="input mb-2"
        placeholder="Search exercises…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search exercises"
      />
      <div className="grid gap-1.5 sm:grid-cols-2">
        {list.slice(0, 60).map((e) => (
          <button
            key={e.id}
            onClick={() => nav(`/train/exercise/${e.id}`, { replace: true })}
            className="glass flex items-center justify-between p-3 text-left text-sm"
          >
            <span>
              <span className="block font-semibold">{e.name}</span>
              <span className="text-xs text-mute">{e.primaryMuscles.join(', ')}</span>
            </span>
            <Icon name="chevronR" size={16} className="text-faint" />
          </button>
        ))}
      </div>
    </div>
  );
}
