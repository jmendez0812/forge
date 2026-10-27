import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { haptic } from '@/lib/fx';
import { Icon, type IconName } from './Icon';

export function cx(...xs: (string | false | null | undefined)[]): string {
  return xs.filter(Boolean).join(' ');
}

export function Card({
  children,
  className,
  glow,
  onClick,
  as = 'div',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  glow?: string;
  onClick?: () => void;
  as?: 'div' | 'button' | 'section';
  'aria-label'?: string;
}) {
  const Comp = as;
  return (
    <Comp
      onClick={onClick}
      className={cx(
        'glass relative block w-full p-4 text-left',
        onClick && 'transition hover:bg-white/[0.06] active:scale-[0.99]',
        className,
      )}
      style={
        glow
          ? { boxShadow: `inset 0 1px 0 rgba(255,255,255,.06), 0 0 calc(40px * var(--glow)) -18px ${glow}` }
          : undefined
      }
      {...rest}
    >
      {children}
    </Comp>
  );
}

export function SectionHeader({ title, action, sub }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-end justify-between gap-2 px-1 first:mt-0">
      <div>
        <h2 className="h2">{title}</h2>
        {sub && <p className="text-xs text-mute">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  sub,
  right,
  back,
}: {
  title: string;
  sub?: ReactNode;
  right?: ReactNode;
  back?: () => void;
}) {
  return (
    <header className="mb-4 flex items-start justify-between gap-3 pt-2">
      <div className="flex min-w-0 items-center gap-2">
        {back && (
          <button onClick={back} className="btn-ghost -ml-1 h-11 w-11 shrink-0 p-0" aria-label="Back">
            <Icon name="chevronL" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="h1 truncate">{title}</h1>
          {sub && <div className="mt-0.5 text-sm text-mute">{sub}</div>}
        </div>
      </div>
      {right}
    </header>
  );
}

export function DeltaChip({
  value,
  unit = 'lb',
  suffix,
  invert,
  digits = 1,
}: {
  value: number | null;
  unit?: string;
  suffix?: string;
  invert?: boolean;
  digits?: number;
}) {
  if (value === null || !Number.isFinite(value)) return <span className="chip">—</span>;
  const good = invert ? value < 0 : value > 0;
  const flat = Math.abs(value) < 10 ** -digits / 2;
  return (
    <span
      className={cx('chip num', flat ? '' : good ? '!border-ok/30 !text-ok' : '!border-bad/30 !text-bad')}
    >
      {flat ? '•' : value > 0 ? '▲' : '▼'} {value > 0 ? '+' : ''}
      {value.toFixed(digits)} {unit}
      {suffix && <span className="text-faint"> {suffix}</span>}
    </span>
  );
}

/** Count-up number (respects reduced motion). */
export function CountUp({
  value,
  digits = 0,
  className,
}: {
  value: number;
  digits?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || document.documentElement.dataset.motion === 'reduce') {
      el.textContent = value.toLocaleString(undefined, {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      });
      return;
    }
    const ctrl = animate(prev.current, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = v.toLocaleString(undefined, {
          maximumFractionDigits: digits,
          minimumFractionDigits: digits,
        });
      },
    });
    prev.current = value;
    return () => ctrl.stop();
  }, [value, digits, reduce]);
  return <span ref={ref} className={cx('num', className)} />;
}

export function Ring({
  value,
  size = 64,
  stroke = 7,
  color = 'url(#ring-grad)',
  track = 'rgba(255,255,255,.07)',
  children,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
  label: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div
      className="relative inline-grid place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${Math.round(v * 100)}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function Bar({
  value,
  color = 'var(--grad)',
  className,
  label,
}: {
  value: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div
      className={cx('h-2 w-full overflow-hidden rounded-full bg-white/[0.06]', className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(v * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${v * 100}%` }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  format,
  label,
  big,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  format?: (v: number) => string;
  label: string;
  big?: boolean;
}) {
  const btn = cx(
    'grid shrink-0 place-items-center rounded-xl bg-white/[0.06] text-ink transition active:scale-90 active:bg-white/15',
    big ? 'h-12 w-12' : 'h-11 w-11',
  );
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      <button
        type="button"
        className={btn}
        onClick={() => {
          haptic(6);
          onChange(Math.max(min, Math.round((value - step) * 100) / 100));
        }}
        aria-label={`Decrease ${label}`}
      >
        <Icon name="minus" size={18} />
      </button>
      <span
        className={cx('num min-w-[2.9rem] text-center font-semibold', big ? 'text-xl' : 'text-lg')}
        aria-live="polite"
      >
        {format ? format(value) : value}
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => {
          haptic(6);
          onChange(Math.round((value + step) * 100) / 100);
        }}
        aria-label={`Increase ${label}`}
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  sub,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  sub?: string;
}) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 py-1">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {sub && <span className="block text-xs text-mute">{sub}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => {
          haptic(8);
          onChange(!checked);
        }}
        className={cx(
          'relative h-7 w-12 shrink-0 rounded-full transition',
          checked ? 'bg-accent2' : 'bg-white/10',
        )}
      >
        <motion.span
          layout
          className="absolute top-1 h-5 w-5 rounded-full bg-white shadow"
          style={{ left: checked ? 26 : 4 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        />
      </button>
    </label>
  );
}

export function Slider({
  label,
  value,
  onChange,
  min = 1,
  max = 10,
  step = 1,
  format,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
  hint?: [string, string];
}) {
  const v = value ?? Math.round((min + max) / 2);
  return (
    <div className="py-2">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className={cx('num text-lg font-semibold', value === null && 'text-faint')}>
          {value === null ? '—' : format ? format(v) : v}
        </span>
      </div>
      <input
        type="range"
        className="h-11 w-full"
        min={min}
        max={max}
        step={step}
        value={v}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && (
        <div className="flex justify-between text-[11px] text-faint">
          <span>{hint[0]}</span>
          <span>{hint[1]}</span>
        </div>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="glass flex gap-1 !rounded-2xl p-1" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => {
            haptic(5);
            onChange(o.value);
          }}
          className={cx(
            'relative min-h-[40px] flex-1 rounded-xl px-3 text-sm font-semibold transition',
            value === o.value ? 'text-white' : 'text-mute hover:text-ink',
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${label}`}
              className="absolute inset-0 rounded-xl bg-white/10"
              transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  wide,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  dismissible?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => dismissible && e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, onClose, dismissible]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center lg:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={dismissible ? onClose : undefined}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cx(
              'glass-strong relative max-h-[90vh] w-full overflow-y-auto rounded-t-[28px] p-5 pb-safe lg:rounded-[28px]',
              wide ? 'lg:max-w-2xl' : 'lg:max-w-md',
            )}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 lg:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="h2">{title}</h2>
              {dismissible && (
                <button onClick={onClose} className="btn-ghost h-10 w-10 p-0" aria-label="Close">
                  <Icon name="x" size={18} />
                </button>
              )}
            </div>
            {children}
            <div className="h-4" />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/5 text-mute">
        <Icon name={icon} size={26} />
      </div>
      <h3 className="font-display font-semibold">{title}</h3>
      <p className="max-w-xs text-sm text-mute">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 pt-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-56 w-full !rounded-[20px]" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 !rounded-[20px]" />
        <Skeleton className="h-24 !rounded-[20px]" />
      </div>
      <Skeleton className="h-40 w-full !rounded-[20px]" />
    </div>
  );
}

export function Banner({
  tone,
  icon,
  title,
  body,
  action,
  pulse,
}: {
  tone: 'warn' | 'bad' | 'info' | 'good';
  icon: IconName;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  pulse?: boolean;
}) {
  const color = { warn: 'var(--warn)', bad: 'var(--bad)', info: 'var(--cyan)', good: 'var(--ok)' }[tone];
  return (
    <div
      className={cx('glass flex items-start gap-3 !rounded-2xl p-3.5', pulse && 'animate-pulseGlow')}
      style={{
        borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
        background: `color-mix(in srgb, ${color} 9%, transparent)`,
      }}
      role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'}
    >
      <span className="mt-0.5 shrink-0" style={{ color }}>
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{title}</div>
        {body && <div className="mt-0.5 text-xs text-mute">{body}</div>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label mb-1 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function NumberInput({
  value,
  onChange,
  step = 0.1,
  ...rest
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  step?: number;
  placeholder?: string;
  'aria-label'?: string;
  className?: string;
}) {
  const [text, setText] = useState(value === null || value === undefined ? '' : String(value));
  useEffect(() => {
    setText(value === null || value === undefined ? '' : String(value));
  }, [value]);
  return (
    <input
      inputMode="decimal"
      type="number"
      step={step}
      className={cx('input num', rest.className)}
      value={text}
      placeholder={rest.placeholder}
      aria-label={rest['aria-label']}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseFloat(e.target.value);
        onChange(Number.isFinite(n) ? n : null);
      }}
    />
  );
}

export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 10 },
        show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 30 } },
      }}
    >
      {children}
    </motion.div>
  );
}
