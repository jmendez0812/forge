import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axis, dateTick, grid, tooltipStyle } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { MetricTile } from '@/components/signature';
import {
  Bar,
  Card,
  DeltaChip,
  EmptyState,
  Field,
  NumberInput,
  PageHeader,
  PageSkeleton,
  SectionHeader,
  Segmented,
  Stepper,
  cx,
} from '@/components/ui';
import { addPhoto, deleteWeight, logWeight, saveMeasurement } from '@/db/actions';
import { db } from '@/db/db';
import type { PhotoAngle } from '@/db/types';
import { addDays, fmtKey, type DateKey } from '@/engine/dates';
import { absVisibility, navyBodyFat } from '@/engine/body';
import { projectGoal, projectionCone } from '@/engine/projection';
import { strengthScore } from '@/engine/strength';
import { useClock, useCore, useUnits } from '@/hooks/useForge';
import { BIG3, big3, bestE1rmByDate, effectiveTargets, weightStats, type Core } from '@/lib/derive';
import { haptic } from '@/lib/fx';
import { downscaleImage } from '@/lib/pwa';
import { useUI } from '@/store/ui';

type Tab = 'weight' | 'photos' | 'measure' | 'strength';

function WeightTab({ core, today }: { core: Core; today: DateKey }) {
  const u = useUnits();
  const toast = useUI((s) => s.toast);
  const [range, setRange] = useState<'4w' | '12w' | 'all'>('12w');
  const ws = useMemo(() => weightStats(core.weights, today), [core.weights, today]);
  const last = core.weights[core.weights.length - 1];
  const [entry, setEntry] = useState<number>(
    Math.round(u.toD(last?.lb ?? core.settings.startWeightLb) * 10) / 10,
  );
  const goals = core.profile.goalWeights;
  const band = effectiveTargets(core, today).phase?.weeklyGainTargetLb ?? [0.5, 1];
  const projections =
    ws.current !== null
      ? (
          [
            ['Happy', goals.happy],
            ['Goal', goals.final],
            ['Stretch', goals.stretch],
          ] as const
        ).map(([n, g]) => ({
          n,
          g,
          p: projectGoal({
            currentLb: ws.current!,
            goalLb: g,
            today,
            fourWeekRate: ws.rate4w,
            rateSamples: ws.samples,
          }),
        }))
      : [];
  const main = projections.find((x) => x.n === 'Goal')?.p;

  const data = useMemo(() => {
    const horizon = range === '4w' ? 28 : range === '12w' ? 84 : 9999;
    const from = range === 'all' ? '0000' : addDays(today, -horizon);
    const rows = new Map<
      string,
      { date: string; raw?: number; trend?: number; mid?: number; cone?: [number, number] }
    >();
    for (const p of ws.trend)
      if (p.date >= from)
        rows.set(p.date, { date: p.date, raw: +u.toD(p.lb).toFixed(1), trend: +u.toD(p.trend).toFixed(2) });
    if (main && ws.current !== null) {
      for (const c of projectionCone(ws.current, main, today, 7)) {
        if (c.date > addDays(today, horizon)) break;
        const r = rows.get(c.date) ?? { date: c.date };
        rows.set(c.date, {
          ...r,
          mid: +u.toD(c.mid).toFixed(2),
          cone: [+u.toD(c.lo).toFixed(2), +u.toD(c.hi).toFixed(2)],
        });
      }
    }
    return [...rows.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [ws, range, today, main, u]);

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label">Log today</div>
          <Stepper
            big
            value={entry}
            onChange={setEntry}
            step={0.2}
            label="Weight entry"
            format={(v) => v.toFixed(1)}
          />
        </div>
        <button
          className="btn-primary"
          onClick={async () => {
            await logWeight(today, u.fromD(entry));
            haptic(15);
            toast({ tone: 'good', title: `Logged ${entry.toFixed(1)} ${u.unit}` });
          }}
        >
          Save
        </button>
      </Card>

      <div className="grid grid-cols-3 gap-2">
        <MetricTile label="Trend" value={ws.current !== null ? u.toD(ws.current) : null} unit={u.unit} />
        <MetricTile
          label="Rate (14d)"
          value={ws.rate14 !== null ? u.toD(ws.rate14) : null}
          digits={2}
          unit={`${u.unit}/wk`}
          sub={`target ${band[0]}–${band[1]}`}
          delta={
            ws.rate14 !== null ? (
              <span
                className={cx(
                  'chip',
                  ws.rate14 >= band[0] && ws.rate14 <= band[1] ? '!text-ok' : '!text-warn',
                )}
              >
                {ws.rate14 >= band[0] && ws.rate14 <= band[1]
                  ? 'in band'
                  : ws.rate14 < band[0]
                    ? 'below'
                    : 'above'}
              </span>
            ) : undefined
          }
        />
        <MetricTile
          label="Logged"
          value={new Set(core.weights.map((w) => w.date)).size}
          digits={0}
          unit="days"
        />
      </div>

      <Card className="!p-2">
        <div className="flex items-center justify-between px-2 pt-1">
          <span className="label">Scale · EMA trend · projection</span>
          <div className="w-40">
            <Segmented
              label="Range"
              value={range}
              onChange={setRange}
              options={[
                { value: '4w', label: '4w' },
                { value: '12w', label: '12w' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
        </div>
        {data.length < 2 ? (
          <EmptyState
            icon="scale"
            title="Log a few weigh-ins"
            body="Daily weights + a smoothed trend line show your real rate of gain."
          />
        ) : (
          <div className="h-64" role="img" aria-label="Weight chart with trend line and projection cone">
            <ResponsiveContainer>
              <ComposedChart data={data} margin={{ top: 12, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="date" tickFormatter={dateTick} {...axis} minTickGap={24} />
                <YAxis
                  {...axis}
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tickFormatter={(v: number) => v.toFixed(0)}
                />
                <Tooltip {...tooltipStyle} labelFormatter={(l) => fmtKey(String(l), 'EEE MMM d, yyyy')} />
                <Area
                  dataKey="cone"
                  name="Likely range"
                  stroke="none"
                  fill="rgba(0,212,255,.14)"
                  isAnimationActive={false}
                />
                <Line
                  dataKey="mid"
                  name="Projection"
                  stroke="#00d4ff"
                  strokeDasharray="5 5"
                  dot={false}
                  strokeWidth={2}
                  connectNulls
                />
                <Scatter dataKey="raw" name="Scale" fill="rgba(163,163,184,.55)" />
                <Line
                  dataKey="trend"
                  name="Trend"
                  stroke="#4d8dff"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                />
                <ReferenceLine x={today} stroke="rgba(255,255,255,.3)" strokeDasharray="2 4" />
                <ReferenceLine
                  y={u.toD(goals.final)}
                  stroke="#e94560"
                  strokeDasharray="4 4"
                  label={{
                    value: `${goals.final}`,
                    fill: '#e94560',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {main && (
        <Card glow="#00d4ff">
          <div className="label">Honest projection</div>
          <p className="mt-1 text-lg font-semibold">
            {main.reached ? (
              `You’re at ${goals.final} lb.`
            ) : (
              <>
                At this pace you reach <span className="grad-text">{goals.final} lb</span> around{' '}
                <span className="text-cyan">{fmtKey(main.date!, 'MMMM yyyy')}</span>
              </>
            )}
          </p>
          {!main.reached && (
            <p className="mt-1 text-xs text-mute">
              Likely window {fmtKey(main.lowDate!, 'MMM d')} – {fmtKey(main.highDate!, 'MMM d, yyyy')} · using{' '}
              {main.rateUsed.toFixed(2)} lb/wk
              {main.basis === 'default' ? ' (default until 4 weeks of data)' : ''}
              {main.clamped ? ' (clamped to the natural 0.2–1.2 lb/wk range)' : ''}
              {main.stalled ? ' — trend is flat, so this assumes the minimum rate' : ''}. Dec 31 is a
              nice-to-have, not a promise.
            </p>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {projections.map(({ n, g, p }) => (
              <div key={n} className="rounded-xl bg-white/5 p-2 text-center">
                <div className="label">
                  {n} · {g}
                </div>
                <div className="num text-sm font-semibold">{p.reached ? '✓' : fmtKey(p.date!, 'MMM yy')}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <SectionHeader title="Entries" />
      <Card className="!p-1.5">
        <ul className="max-h-72 overflow-y-auto">
          {[...core.weights]
            .reverse()
            .slice(0, 40)
            .map((w) => (
              <li
                key={w.id}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-white/5"
              >
                <span>{fmtKey(w.date, 'EEE MMM d')}</span>
                <span className="flex items-center gap-3">
                  <span className="num">{u.fmt(w.lb)}</span>
                  <button
                    className="text-faint hover:text-bad"
                    aria-label={`Delete ${fmtKey(w.date)} weight`}
                    onClick={() => deleteWeight(w.id)}
                  >
                    <Icon name="x" size={14} />
                  </button>
                </span>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}

function BlobImg({
  blob,
  alt,
  className,
  style,
}: {
  blob: Blob;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img src={url} alt={alt} className={className} style={style} draggable={false} /> : null;
}

function PhotosTab({ today }: { today: DateKey }) {
  const photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray());
  const [angle, setAngle] = useState<PhotoAngle>('front');
  const [busy, setBusy] = useState(false);
  const [split, setSplit] = useState(50);
  const [overlay, setOverlay] = useState(true);
  const ofAngle = (photos ?? []).filter((p) => p.angle === angle);
  const dates = [...new Set(ofAngle.map((p) => p.date))];
  const [a, setA] = useState<string>('');
  const [b, setB] = useState<string>('');
  const pa = ofAngle.find((p) => p.date === (a || dates[dates.length - 1]));
  const pb = ofAngle.find((p) => p.date === (b || dates[0]));

  return (
    <div className="space-y-3">
      <Card>
        <div className="mb-3 w-full">
          <Segmented
            label="Angle"
            value={angle}
            onChange={setAngle}
            options={[
              { value: 'front', label: 'Front' },
              { value: 'side', label: 'Side' },
              { value: 'back', label: 'Back' },
            ]}
          />
        </div>
        <label className={cx('btn-primary w-full cursor-pointer', busy && 'opacity-50')}>
          <Icon name="camera" size={18} /> {busy ? 'Saving…' : `Add ${angle} photo`}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              try {
                await addPhoto(today, angle, await downscaleImage(f, 1600));
              } finally {
                setBusy(false);
                e.target.value = '';
              }
            }}
          />
        </label>
        <p className="mt-2 text-center text-[11px] text-faint">
          Stored only on this device · downscaled to ≤ 1600 px · weekly reminder on photo day
        </p>
      </Card>

      {dates.length >= 2 && pa && pb ? (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <span className="label">Compare</span>
            <label className="flex items-center gap-1.5 text-xs text-mute">
              <input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} /> date
              overlay
            </label>
          </div>
          <div className="mb-2 grid grid-cols-2 gap-2">
            <select
              className="input"
              value={pa.date}
              onChange={(e) => setA(e.target.value)}
              aria-label="Before date"
            >
              {dates.map((d) => (
                <option key={d} value={d}>
                  {fmtKey(d, 'MMM d, yyyy')}
                </option>
              ))}
            </select>
            <select
              className="input"
              value={pb.date}
              onChange={(e) => setB(e.target.value)}
              aria-label="After date"
            >
              {dates.map((d) => (
                <option key={d} value={d}>
                  {fmtKey(d, 'MMM d, yyyy')}
                </option>
              ))}
            </select>
          </div>
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-black">
            <BlobImg
              blob={pb.blob}
              alt={`After ${pb.date}`}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
              <BlobImg
                blob={pa.blob}
                alt={`Before ${pa.date}`}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_white]"
              style={{ left: `${split}%` }}
            />
            {overlay && (
              <>
                <span className="chip absolute left-2 top-2 !bg-black/60 !text-white">
                  {fmtKey(pa.date, 'MMM d')}
                </span>
                <span className="chip absolute right-2 top-2 !bg-black/60 !text-white">
                  {fmtKey(pb.date, 'MMM d')}
                </span>
              </>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            className="mt-2 h-11 w-full"
            aria-label="Compare slider"
          />
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon="camera"
            title="Two dates to compare"
            body="Take a photo today and again next week — the before/after slider appears here."
          />
        </Card>
      )}

      <div className="grid grid-cols-3 gap-2">
        {ofAngle.map((p) => (
          <div key={p.id} className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-white/5">
            <BlobImg blob={p.blob} alt={`${p.angle} ${p.date}`} className="h-full w-full object-cover" />
            <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px]">
              {fmtKey(p.date)}
            </span>
            <button
              className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-lg bg-black/60 opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              aria-label="Delete photo"
              onClick={() => confirm('Delete this photo?') && db.photos.delete(p.id)}
            >
              <Icon name="trash" size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function MeasureTab({ core, today }: { core: Core; today: DateKey }) {
  const rows = useLiveQuery(() => db.measurements.orderBy('date').toArray());
  const lastM = rows?.[rows.length - 1];
  const [m, setM] = useState<Record<string, number | null>>({});
  const toast = useUI((s) => s.toast);
  const val = (k: string) =>
    k in m ? m[k] : (((lastM as Record<string, unknown> | undefined)?.[k] as number | undefined) ?? null);
  const navy =
    val('waistIn') && val('neckIn')
      ? navyBodyFat({
          sex: core.profile.sex,
          heightIn: core.profile.heightIn,
          waistIn: val('waistIn')!,
          neckIn: val('neckIn')!,
        })
      : null;
  const bf = val('bodyFatPct') ?? (navy !== null ? Math.round(navy * 10) / 10 : null);
  const vis = absVisibility(bf);
  const fields: [string, string][] = [
    ['waistIn', 'Waist'],
    ['navelWaistIn', 'Waist @ navel'],
    ['chestIn', 'Chest'],
    ['armIn', 'Arm'],
    ['thighIn', 'Thigh'],
    ['neckIn', 'Neck'],
  ];
  return (
    <div className="space-y-3">
      <Card glow="#39c77a">
        <div className="flex items-baseline justify-between">
          <span className="label">Abs visibility</span>
          <span className="num text-sm">{bf !== null ? `${bf}% → target 10–12%` : 'add waist + neck'}</span>
        </div>
        <Bar
          className="mt-2 !h-3"
          value={vis ?? 0}
          color="linear-gradient(90deg,#f0a030,#39c77a)"
          label="Abs visibility"
        />
        <p className="mt-2 text-xs text-mute">
          Abs show up during the cut (Block 3). Navy tape estimate{' '}
          {navy !== null ? `≈ ${navy.toFixed(1)}%` : '—'} — use it for trend, not precision.
        </p>
      </Card>
      <Card>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const out: Record<string, number> = {};
            for (const [k] of [...fields, ['bodyFatPct', '']]) {
              const v = val(k);
              if (v !== null) out[k] = v;
            }
            if (navy !== null && out.bodyFatPct === undefined) out.bodyFatPct = Math.round(navy * 10) / 10;
            await saveMeasurement({ date: today, ...out });
            setM({});
            toast({ tone: 'good', title: 'Measurements saved' });
          }}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {fields.map(([k, label]) => (
              <Field key={k} label={`${label} (in)`}>
                <NumberInput
                  value={val(k)}
                  onChange={(v) => setM({ ...m, [k]: v })}
                  step={0.25}
                  aria-label={label}
                />
              </Field>
            ))}
            <Field label="Body fat % (manual)" hint="Leave blank to use Navy estimate">
              <NumberInput
                value={'bodyFatPct' in m ? m.bodyFatPct : null}
                onChange={(v) => setM({ ...m, bodyFatPct: v })}
                step={0.5}
                aria-label="Body fat percent"
              />
            </Field>
          </div>
          <button className="btn-primary w-full" type="submit">
            Save measurements
          </button>
        </form>
      </Card>
      {rows && rows.length > 1 && (
        <Card className="!p-2">
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={rows} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="date" tickFormatter={dateTick} {...axis} />
                <YAxis {...axis} domain={['auto', 'auto']} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  dataKey="waistIn"
                  name="Waist"
                  stroke="#f0a030"
                  dot={false}
                  strokeWidth={2}
                  connectNulls
                />
                <Line
                  dataKey="chestIn"
                  name="Chest"
                  stroke="#e94560"
                  dot={false}
                  strokeWidth={2}
                  connectNulls
                />
                <Line dataKey="armIn" name="Arm" stroke="#7f77dd" dot={false} strokeWidth={2} connectNulls />
                <Line
                  dataKey="thighIn"
                  name="Thigh"
                  stroke="#00d4ff"
                  dot={false}
                  strokeWidth={2}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
    </div>
  );
}

function StrengthTab({ core, today }: { core: Core; today: DateKey }) {
  const u = useUnits();
  const b = big3(core);
  const ws = weightStats(core.weights, today);
  const bw = ws.current ?? core.settings.startWeightLb;
  const score = strengthScore(b, bw);
  const series = useMemo(() => {
    const m = new Map<string, Record<string, number | string>>();
    for (const [k, id] of Object.entries(BIG3))
      for (const p of bestE1rmByDate(id, core.sessions))
        m.set(p.date, { ...(m.get(p.date) ?? { date: p.date }), [k]: Math.round(u.toD(p.e1rm)) });
    return [...m.values()].sort((x, y) => (String(x.date) < String(y.date) ? -1 : 1));
  }, [core.sessions, u]);
  const start = core.settings.startLifts;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {(['bench', 'squat', 'deadlift'] as const).map((k) => (
          <Card
            key={k}
            className="!p-3 text-center"
            glow={k === 'bench' ? '#e94560' : k === 'squat' ? '#00d4ff' : '#7f77dd'}
          >
            <div className="label capitalize">{k}</div>
            <div className="num text-2xl font-bold">{Math.round(u.toD(b[k]))}</div>
            <DeltaChip value={u.toD(b[k] - start[k])} unit={u.unit} digits={0} />
          </Card>
        ))}
      </div>
      <Card className="flex items-center justify-between">
        <div>
          <div className="label">Strength score</div>
          <div className="text-xs text-mute">(bench + squat + deadlift e1RM) ÷ bodyweight</div>
        </div>
        <div className="num text-3xl font-bold grad-text">{score.toFixed(2)}×</div>
      </Card>
      <Card className="!p-2">
        {series.length < 2 ? (
          <EmptyState
            icon="trophy"
            title="Big-3 trend appears after 2 sessions"
            body="Log Monday bench, Tuesday deadlift, Wednesday squat."
          />
        ) : (
          <div className="h-60">
            <ResponsiveContainer>
              <LineChart data={series} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="date" tickFormatter={dateTick} {...axis} />
                <YAxis {...axis} domain={['auto', 'auto']} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  dataKey="bench"
                  name="Bench"
                  stroke="#e94560"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 2 }}
                />
                <Line
                  dataKey="squat"
                  name="Squat"
                  stroke="#00d4ff"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 2 }}
                />
                <Line
                  dataKey="deadlift"
                  name="Deadlift"
                  stroke="#7f77dd"
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function Body() {
  const core = useCore();
  const { today } = useClock();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'weight';
  if (!core) return <PageSkeleton />;
  return (
    <div>
      <PageHeader title="Body" sub="Trend, photos, measurements and strength" />
      <div className="mb-3">
        <Segmented
          label="Body section"
          value={tab}
          onChange={(t) => setParams({ tab: t }, { replace: true })}
          options={[
            { value: 'weight', label: 'Weight' },
            { value: 'photos', label: 'Photos' },
            { value: 'measure', label: 'Measure' },
            { value: 'strength', label: 'Strength' },
          ]}
        />
      </div>
      {tab === 'weight' && <WeightTab core={core} today={today} />}
      {tab === 'photos' && <PhotosTab today={today} />}
      {tab === 'measure' && <MeasureTab core={core} today={today} />}
      {tab === 'strength' && <StrengthTab core={core} today={today} />}
    </div>
  );
}
