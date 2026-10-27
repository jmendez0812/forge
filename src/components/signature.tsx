import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { addDays, fmtKey, rangeKeys, startOfWeek, type DateKey } from '@/engine/dates';
import { confetti, haptic, playSound } from '@/lib/fx';
import { useUI } from '@/store/ui';
import { Icon } from './Icon';
import { CountUp, cx } from './ui';

/** Global SVG gradients referenced by rings. */
export function SvgDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e94560" />
          <stop offset="1" stopColor="#7f77dd" />
        </linearGradient>
        <linearGradient id="ring-train" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4f7b" />
          <stop offset="1" stopColor="#e94560" />
        </linearGradient>
        <linearGradient id="ring-fuel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0a030" />
          <stop offset="1" stopColor="#39c77a" />
        </linearGradient>
        <linearGradient id="ring-recover" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00d4ff" />
          <stop offset="1" stopColor="#9b8cff" />
        </linearGradient>
      </defs>
    </svg>
  );
}

// ── TriRing ───────────────────────────────────────────────────────────────

export function TriRing({
  train,
  fuel,
  recover,
  readiness,
  label,
  size = 236,
}: {
  train: number;
  fuel: number;
  recover: number;
  readiness: number;
  label: string;
  size?: number;
}) {
  const rings = [
    { v: train, color: 'url(#ring-train)', name: 'Train', glow: '#ff4f7b' },
    { v: fuel, color: 'url(#ring-fuel)', name: 'Fuel', glow: '#f0a030' },
    { v: recover, color: 'url(#ring-recover)', name: 'Recover', glow: '#00d4ff' },
  ];
  const stroke = size * 0.072;
  const gap = stroke * 0.42;
  return (
    <div
      className="relative"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Train ${Math.round(train * 100)}%, Fuel ${Math.round(fuel * 100)}%, Recover ${Math.round(recover * 100)}%. Readiness ${readiness}, ${label}.`}
    >
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        {rings.map((r, i) => {
          const radius = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * radius;
          const v = Math.max(0, Math.min(1, r.v));
          return (
            <g key={r.name}>
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="rgba(255,255,255,.06)"
                strokeWidth={stroke}
                fill="none"
              />
              <motion.circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={r.color}
                strokeWidth={stroke}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={c}
                initial={{ strokeDashoffset: c }}
                animate={{ strokeDashoffset: c * (1 - Math.max(0.002, v)) }}
                transition={{ duration: 1.4, delay: 0.15 * i, ease: [0.16, 1, 0.3, 1] }}
                style={{ filter: `drop-shadow(0 0 calc(6px * var(--glow)) ${r.glow}88)` }}
              />
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="label !text-[10px]">Readiness</div>
          <CountUp
            value={readiness}
            className="block font-display text-5xl font-bold leading-none tracking-tight"
          />
          <div
            className={cx(
              'mt-1 text-xs font-semibold',
              readiness >= 75 ? 'text-ok' : readiness >= 55 ? 'text-cyan' : 'text-warn',
            )}
          >
            {label}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RingLegend({ items }: { items: { name: string; value: string; color: string }[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      {items.map((i) => (
        <div key={i.name} className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: i.color, boxShadow: `0 0 10px ${i.color}` }}
          />
          <span className="label w-16">{i.name}</span>
          <span className="num text-sm font-semibold">{i.value}</span>
        </div>
      ))}
    </div>
  );
}

// ── Sparkline + MetricTile ─────────────────────────────────────────────────

export function Sparkline({
  data,
  color = '#7f77dd',
  height = 32,
  width = 96,
}: {
  data: number[];
  color?: string;
  height?: number;
  width?: number;
}) {
  const path = useMemo(() => {
    if (data.length < 2) return '';
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    return data
      .map(
        (v, i) =>
          `${i === 0 ? 'M' : 'L'}${((i / (data.length - 1)) * width).toFixed(1)},${(height - 3 - ((v - min) / span) * (height - 6)).toFixed(1)}`,
      )
      .join(' ');
  }, [data, height, width]);
  if (!path) return <div style={{ width, height }} />;
  const id = `sp-${color.replace('#', '')}`;
  return (
    <svg width={width} height={height} aria-hidden="true" className="overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L${width},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <motion.path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1 }}
      />
    </svg>
  );
}

export function MetricTile({
  label,
  value,
  digits = 1,
  unit,
  delta,
  spark,
  color,
  onClick,
  sub,
}: {
  label: string;
  value: number | null;
  digits?: number;
  unit?: string;
  delta?: React.ReactNode;
  spark?: number[];
  color?: string;
  onClick?: () => void;
  sub?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="glass flex min-h-[112px] flex-col justify-between p-3.5 text-left transition hover:bg-white/[0.06] active:scale-[0.98]"
      aria-label={`${label}: ${value ?? 'no data'} ${unit ?? ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="label">{label}</span>
        {spark && <Sparkline data={spark} color={color} width={64} height={24} />}
      </div>
      <div>
        <div className="flex items-baseline gap-1">
          {value === null ? (
            <span className="num text-2xl font-semibold text-faint">—</span>
          ) : (
            <CountUp value={value} digits={digits} className="text-2xl font-semibold" />
          )}
          {unit && <span className="text-xs text-mute">{unit}</span>}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {delta}
          {sub && <span className="text-[11px] text-faint">{sub}</span>}
        </div>
      </div>
    </button>
  );
}

// ── Rest timer ─────────────────────────────────────────────────────────────

export function RestTimer() {
  const { rest, adjustRest, stopRest } = useUI();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest]);
  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  useEffect(() => {
    if (rest && left === 0) {
      haptic([200, 100, 200]);
      playSound('done');
      const t = setTimeout(stopRest, 1200);
      return () => clearTimeout(t);
    }
    if (rest && left > 0 && left <= 3) playSound('tick');
  }, [left, rest, stopRest]);
  const size = 76;
  const r = 32;
  const c = 2 * Math.PI * r;
  const frac = rest ? left / rest.duration : 0;
  return (
    <AnimatePresence>
      {rest && (
        <motion.div
          className="fixed inset-x-3 bottom-[88px] z-40 mx-auto max-w-md lg:bottom-6"
          initial={{ y: 120, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 120, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
          role="timer"
          aria-live="polite"
          aria-label={`Rest timer ${left} seconds`}
        >
          <div className="glass-strong flex items-center gap-3 rounded-3xl p-3">
            <div className="relative grid place-items-center" style={{ width: size, height: size }}>
              <svg width={size} height={size} className="-rotate-90">
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke="rgba(255,255,255,.08)"
                  strokeWidth={6}
                  fill="none"
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke="url(#ring-recover)"
                  strokeWidth={6}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={c * (1 - frac)}
                  style={{ transition: 'stroke-dashoffset .25s linear' }}
                />
              </svg>
              <span className={cx('num absolute text-lg font-bold', left === 0 && 'text-ok')}>
                {left === 0 ? 'GO' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="label">Rest</div>
              <div className="truncate text-sm font-semibold">{rest.label}</div>
            </div>
            <button
              className="btn-ghost h-11 w-12 p-0 text-xs"
              onClick={() => adjustRest(-15)}
              aria-label="Subtract 15 seconds"
            >
              −15
            </button>
            <button
              className="btn-ghost h-11 w-12 p-0 text-xs"
              onClick={() => adjustRest(15)}
              aria-label="Add 15 seconds"
            >
              +15
            </button>
            <button className="btn-primary h-11 w-12 p-0" onClick={stopRest} aria-label="Skip rest">
              <Icon name="x" size={18} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── PR celebration ─────────────────────────────────────────────────────────

export function PRCelebration() {
  const { pr, clearPR } = useUI();
  useEffect(() => {
    if (!pr) return;
    confetti({ x: 0.5, y: 0.35 });
    playSound('pr');
    haptic([30, 40, 30, 40, 80]);
    const t = setTimeout(clearPR, 2600);
    return () => clearTimeout(t);
  }, [pr, clearPR]);
  return (
    <AnimatePresence>
      {pr && (
        <motion.div
          key={pr.key}
          className="pointer-events-none fixed inset-x-0 top-[22%] z-[90] flex justify-center"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 1.2, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 18 }}
          role="status"
          aria-live="assertive"
        >
          <div
            className="rounded-3xl px-7 py-4 text-center"
            style={{
              background: 'linear-gradient(135deg, rgba(233,69,96,.95), rgba(127,119,221,.95))',
              boxShadow:
                '0 0 calc(60px * var(--glow)) rgba(233,69,96,.7), 0 0 0 1px rgba(255,255,255,.25) inset',
            }}
          >
            <div className="flex items-center justify-center gap-2 font-display text-3xl font-black tracking-tight text-white">
              <Icon name="trophy" size={28} /> NEW PR
            </div>
            <div className="mt-1 text-sm font-semibold text-white/90">{pr.label}</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Heatmap + streak flame ─────────────────────────────────────────────────

export function Heatmap({
  values,
  end,
  weeks = 13,
  color = '57,199,122',
  label,
}: {
  values: Map<DateKey, number>;
  end: DateKey;
  weeks?: number;
  color?: string;
  label: string;
}) {
  const start = addDays(startOfWeek(end), -(weeks - 1) * 7);
  const days = rangeKeys(start, addDays(startOfWeek(end), 6));
  const cols: DateKey[][] = [];
  for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7));
  return (
    <div className="overflow-x-auto no-scrollbar" role="img" aria-label={label}>
      <div className="flex gap-[3px]">
        {cols.map((col, ci) => (
          <div key={ci} className="flex flex-col gap-[3px]">
            {col.map((d) => {
              const v = values.get(d);
              const future = d > end;
              return (
                <div
                  key={d}
                  title={`${fmtKey(d, 'EEE MMM d')}: ${v === undefined ? 'no data' : `${Math.round(v * 100)}%`}`}
                  className={cx('h-[13px] w-[13px] rounded-[3px]', d === end && 'ring-1 ring-cyan')}
                  style={{
                    background: future
                      ? 'transparent'
                      : v === undefined
                        ? 'rgba(255,255,255,.05)'
                        : `rgba(${color},${0.15 + v * 0.85})`,
                    border: future ? '1px dashed rgba(255,255,255,.06)' : undefined,
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StreakFlame({ days, label = 'day shake streak' }: { days: number; label?: string }) {
  const lit = days > 0;
  return (
    <div className="flex items-center gap-1.5" aria-label={`${days} ${label}`}>
      <span
        className={cx('inline-block', lit && 'animate-flicker')}
        style={{
          color: lit ? '#f0a030' : 'var(--faint)',
          filter: lit ? 'drop-shadow(0 0 calc(8px * var(--glow)) #f0a030)' : undefined,
          transformOrigin: 'bottom',
        }}
      >
        <Icon name="flame" size={22} />
      </span>
      <span className="num text-lg font-bold">{days}</span>
    </div>
  );
}
