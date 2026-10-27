import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BodyMap } from '@/components/BodyMap';
import { axis, grid, tooltipStyle } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { Heatmap } from '@/components/signature';
import { Banner, Card, PageHeader, PageSkeleton, SectionHeader, cx } from '@/components/ui';
import type { Muscle } from '@/db/types';
import { addDays, fmtKey, lastNDays, startOfWeek, weekday } from '@/engine/dates';
import {
  generateInsights,
  shakeCorrelation,
  weeklyRecommendations,
  type WeekSummary,
} from '@/engine/insights';
import { WEEKLY_SET_TARGET } from '@/engine/strength';
import { useClock, useCore } from '@/hooks/useForge';
import {
  dayAdherence,
  effectiveTargets,
  insightContext,
  weekMuscleSets,
  weekSummary,
  weeklyShakeWeight,
} from '@/lib/derive';

function exportPng(w: WeekSummary, recs: string[], name: string) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d');
  if (!g) return;
  const bg = g.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, '#120c22');
  bg.addColorStop(1, '#07070d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1350);
  const glow = g.createRadialGradient(100, 80, 10, 100, 80, 600);
  glow.addColorStop(0, 'rgba(233,69,96,.35)');
  glow.addColorStop(1, 'rgba(233,69,96,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1080, 700);
  g.fillStyle = '#f2f2f8';
  g.font = 'bold 64px "Space Grotesk Variable", sans-serif';
  g.fillText('FORGE · Weekly review', 70, 140);
  g.fillStyle = '#a3a3b8';
  g.font = '34px "Inter Variable", sans-serif';
  g.fillText(`${name} · week of ${fmtKey(w.start, 'MMM d, yyyy')}`, 70, 195);
  const stats: [string, string][] = [
    ['Adherence', `${w.adherencePct}%`],
    ['Avg kcal', w.avgKcal ? `${Math.round(w.avgKcal)}` : '—'],
    ['Avg protein', w.avgProtein ? `${Math.round(w.avgProtein)} g` : '—'],
    [
      'Trend Δ',
      w.weightDelta !== null ? `${w.weightDelta >= 0 ? '+' : ''}${w.weightDelta.toFixed(1)} lb` : '—',
    ],
    ['Sessions', `${w.sessions}/${w.plannedSessions}`],
    ['Shakes', `${w.shakes}/7`],
    ['Sleep', w.sleepAvg ? `${w.sleepAvg.toFixed(1)} h` : '—'],
    ['PRs', `${w.prs.length}`],
  ];
  stats.forEach(([k, v], i) => {
    const x = 70 + (i % 2) * 480;
    const y = 300 + Math.floor(i / 2) * 150;
    g.fillStyle = 'rgba(255,255,255,.05)';
    g.beginPath();
    g.roundRect(x, y, 450, 120, 24);
    g.fill();
    g.fillStyle = '#6c6c85';
    g.font = '600 24px "Inter Variable", sans-serif';
    g.fillText(k.toUpperCase(), x + 28, y + 42);
    g.fillStyle = '#f2f2f8';
    g.font = 'bold 48px "JetBrains Mono Variable", monospace';
    g.fillText(v, x + 28, y + 98);
  });
  g.fillStyle = '#00d4ff';
  g.font = '600 26px "Inter Variable", sans-serif';
  g.fillText('NEXT WEEK', 70, 940);
  g.fillStyle = '#f2f2f8';
  g.font = '30px "Inter Variable", sans-serif';
  let y = 990;
  recs.forEach((r, i) => {
    const words = `${i + 1}. ${r}`.split(' ');
    let line = '';
    for (const word of words) {
      if (g.measureText(line + word).width > 940) {
        g.fillText(line, 70, y);
        y += 42;
        line = '   ';
      }
      line += word + ' ';
    }
    g.fillText(line, 70, y);
    y += 60;
  });
  c.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `forge-review-${w.start}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/png');
}

export default function Insights() {
  const core = useCore();
  const { today, nowMin } = useClock();
  const defaultWeek = weekday(today) === 7 ? startOfWeek(today) : addDays(startOfWeek(today), -7);
  const [week, setWeek] = useState(defaultWeek);
  const data = useMemo(() => {
    if (!core) return null;
    const w = weekSummary(core, week);
    const band = effectiveTargets(core, week).phase?.weeklyGainTargetLb ?? [0.5, 1];
    const recs = weeklyRecommendations(w, band);
    const corr = shakeCorrelation(weeklyShakeWeight(core, today));
    const sets = weekMuscleSets(core, startOfWeek(today), today);
    const mapSets = new Map<Muscle, number>([...sets.entries()].map(([m, v]) => [m, v.sets]));
    const heat = new Map(
      lastNDays(today, 91)
        .filter((d) => d >= core.profile.startDate)
        .map((d) => {
          const a = dayAdherence(core, d);
          const parts = [
            a.kcalOk,
            a.proteinOk,
            a.supplementsOk,
            ...(a.workoutDone === null ? [] : [a.workoutDone]),
          ];
          return [d, parts.filter(Boolean).length / parts.length] as const;
        }),
    );
    const insights = generateInsights(insightContext(core, today, nowMin));
    return { w, recs, corr, mapSets, heat, insights };
  }, [core, week, today, nowMin]);
  if (!core || !data) return <PageSkeleton />;
  const { w, recs, corr, mapSets, heat, insights } = data;
  const stat = (label: string, value: string, sub?: string, good?: boolean) => (
    <Card className="!p-3">
      <div className="label">{label}</div>
      <div className={cx('num text-xl font-bold', good === true && 'text-ok', good === false && 'text-warn')}>
        {value}
      </div>
      {sub && <div className="text-[11px] text-faint">{sub}</div>}
    </Card>
  );

  return (
    <div>
      <PageHeader
        title="Insights"
        sub="Weekly review · generated every Sunday"
        right={
          <div className="no-print flex gap-1">
            <button
              className="btn-ghost h-11 w-11 p-0"
              aria-label="Export review as image"
              onClick={() => exportPng(w, recs, core.profile.name)}
            >
              <Icon name="download" size={18} />
            </button>
            <button
              className="btn-ghost h-11 w-11 p-0"
              aria-label="Print or save as PDF"
              onClick={() => window.print()}
            >
              <Icon name="note" size={18} />
            </button>
          </div>
        }
      />
      <div className="mb-3 flex items-center justify-between">
        <button
          className="btn-ghost h-10 w-10 p-0"
          onClick={() => setWeek(addDays(week, -7))}
          aria-label="Previous week"
        >
          <Icon name="chevronL" />
        </button>
        <span className="font-display font-semibold">Week of {fmtKey(week, 'MMM d')}</span>
        <button
          className="btn-ghost h-10 w-10 p-0"
          disabled={addDays(week, 7) > today}
          onClick={() => setWeek(addDays(week, 7))}
          aria-label="Next week"
        >
          <Icon name="chevronR" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stat('Adherence', `${w.adherencePct}%`, 'workout · kcal · protein · supps', w.adherencePct >= 80)}
        {stat(
          'Avg kcal',
          w.avgKcal ? Math.round(w.avgKcal).toLocaleString() : '—',
          `target ${w.kcalTarget.toLocaleString()}`,
          w.avgKcal ? w.avgKcal >= w.kcalTarget * 0.9 : undefined,
        )}
        {stat(
          'Avg protein',
          w.avgProtein ? `${Math.round(w.avgProtein)} g` : '—',
          `target ${w.proteinTarget} g`,
          w.avgProtein ? w.avgProtein >= w.proteinTarget * 0.95 : undefined,
        )}
        {stat(
          'Trend Δ',
          w.weightDelta !== null ? `${w.weightDelta >= 0 ? '+' : ''}${w.weightDelta.toFixed(1)} lb` : '—',
          'EMA week change',
        )}
        {stat('Sessions', `${w.sessions}/${w.plannedSessions}`)}
        {stat('Shakes', `${w.shakes}/7`, undefined, w.shakes >= 6)}
        {stat(
          'Sleep avg',
          w.sleepAvg ? `${w.sleepAvg.toFixed(1)} h` : '—',
          undefined,
          w.sleepAvg ? w.sleepAvg >= 7 : undefined,
        )}
        {stat('PRs', String(w.prs.length))}
      </div>

      <SectionHeader title="Do this next week" />
      <Card glow="#00d4ff">
        <ol className="space-y-2.5">
          {recs.map((r, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-cyan/15 text-xs font-bold text-cyan">
                {i + 1}
              </span>
              {r}
            </li>
          ))}
        </ol>
      </Card>

      {insights.length > 0 && (
        <>
          <SectionHeader title="Right now" />
          <div className="space-y-2">
            {insights.slice(0, 4).map((i) => (
              <Banner
                key={i.id}
                tone={
                  i.tone === 'good' ? 'good' : i.tone === 'bad' ? 'bad' : i.tone === 'warn' ? 'warn' : 'info'
                }
                icon={i.tone === 'good' ? 'sparkle' : 'info'}
                title={i.title}
                body={i.body}
              />
            ))}
          </div>
        </>
      )}

      <SectionHeader title="Correlation" />
      <Card>
        {corr ? (
          <p className="text-sm">
            Weeks with <b>≥ 6 shakes</b> gained{' '}
            <span className="num font-bold text-ok">
              {corr.highAvg >= 0 ? '+' : ''}
              {corr.highAvg.toFixed(1)} lb
            </span>{' '}
            vs{' '}
            <span className="num font-bold text-warn">
              {corr.lowAvg >= 0 ? '+' : ''}
              {corr.lowAvg.toFixed(1)} lb
            </span>{' '}
            in weeks with fewer
            <span className="text-faint">
              {' '}
              ({corr.nHigh} vs {corr.nLow} weeks)
            </span>
            .
          </p>
        ) : (
          <p className="text-sm text-mute">
            After a few weeks of weights and shakes, FORGE shows how shake consistency moves your trend.
          </p>
        )}
      </Card>

      <SectionHeader
        title="Hard sets per muscle"
        sub={`Week of ${fmtKey(w.start)} · target ${WEEKLY_SET_TARGET[0]}–${WEEKLY_SET_TARGET[1]}`}
      />
      <Card className="!p-2">
        {w.setsByMuscle.length ? (
          <div style={{ height: Math.max(160, w.setsByMuscle.length * 26) }}>
            <ResponsiveContainer>
              <BarChart
                data={[...w.setsByMuscle]}
                layout="vertical"
                margin={{ top: 6, right: 16, left: 20, bottom: 0 }}
              >
                <CartesianGrid {...grid} horizontal={false} vertical />
                <XAxis type="number" {...axis} />
                <YAxis type="category" dataKey="muscle" {...axis} width={80} />
                <Tooltip {...tooltipStyle} />
                <ReferenceArea
                  x1={WEEKLY_SET_TARGET[0]}
                  x2={WEEKLY_SET_TARGET[1]}
                  fill="rgba(57,199,122,.08)"
                />
                <Bar dataKey="sets" fill="#e94560" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="p-4 text-sm text-mute">No completed sessions this week.</p>
        )}
      </Card>

      <SectionHeader title="Body map" sub="Muscles trained this week by sets" />
      <Card>
        <BodyMap sets={mapSets} />
      </Card>

      <SectionHeader title="Adherence" sub="Last 13 weeks" />
      <Card>
        <Heatmap values={heat} end={today} label="Daily adherence heatmap" />
      </Card>

      {w.prs.length > 0 && (
        <>
          <SectionHeader title="PRs this week" />
          <Card className="space-y-1">
            {w.prs.map((p, i) => (
              <div key={i} className="flex justify-between text-sm">
                <span>
                  <Icon name="trophy" size={14} className="mr-1 inline text-accent" />
                  {p.name}
                </span>
                <span className="num">
                  {p.weight} × {p.reps}
                </span>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}
