import { AnimatePresence, motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getKV, logWeight, setKV, setSetting } from '@/db/actions';
import { db } from '@/db/db';
import { addDays, fmtMinutes, parseHHMM, weekday } from '@/engine/dates';
import { useClock, useCore, useSettings } from '@/hooks/useForge';
import { defaultShakeKcal, isShakeLog, programDayFor } from '@/lib/derive';
import { notify } from '@/lib/pwa';
import { useUI } from '@/store/ui';
import { Icon } from './Icon';
import { Field, NumberInput, Sheet, cx } from './ui';

// ── Error boundary ───────────────────────────────────────────────────────────

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FORGE crashed', error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="glass mx-auto mt-10 max-w-md p-6 text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-bad/15 text-bad">
          <Icon name="warning" />
        </div>
        <h2 className="h2">Something broke on this screen</h2>
        <p className="mt-1 text-sm text-mute">
          Your data is safe on this device. Try again, or export a backup from Settings.
        </p>
        <pre className="mt-3 max-h-24 overflow-auto rounded-xl bg-black/30 p-2 text-left text-[11px] text-faint">
          {this.state.error.message}
        </pre>
        <button className="btn-primary mt-4" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}

// ── Toasts ──────────────────────────────────────────────────────────────────

export function Toasts() {
  const { toasts, dismiss } = useUI();
  const color = { info: 'var(--cyan)', good: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' };
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex flex-col items-center gap-2 p-3 pt-[max(12px,env(safe-area-inset-top))]"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ y: -30, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -20, opacity: 0 }}
            className="glass-strong pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl p-3"
            role={t.tone === 'bad' || t.tone === 'warn' ? 'alert' : 'status'}
          >
            <span
              className="mt-1 h-2 w-2 shrink-0 rounded-full"
              style={{ background: color[t.tone], boxShadow: `0 0 10px ${color[t.tone]}` }}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">{t.title}</div>
              {t.body && <div className="text-xs text-mute">{t.body}</div>}
              {t.action && (
                <Link
                  to={t.action.to}
                  onClick={() => dismiss(t.id)}
                  className="mt-1 inline-block text-xs font-semibold text-cyan"
                >
                  {t.action.label} →
                </Link>
              )}
            </div>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-faint hover:text-ink">
              <Icon name="x" size={16} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ── Onboarding (first launch) ────────────────────────────────────────────────

export function Onboarding() {
  const settings = useSettings();
  const profile = useLiveQuery(() => db.profile.get('me'));
  const { today } = useClock();
  const [name, setName] = useState('');
  const [weight, setWeight] = useState<number | null>(null);
  const [start, setStart] = useState('');
  useEffect(() => {
    if (profile && !name) {
      setName(profile.name);
      setStart(profile.startDate);
    }
    if (settings && weight === null) setWeight(settings.startWeightLb);
  }, [profile, settings, name, weight]);
  if (!settings || settings.onboarded || !profile) return null;
  return (
    <Sheet open onClose={() => undefined} title="Welcome to FORGE" dismissible={false}>
      <div className="space-y-4">
        <p className="text-sm text-mute">
          Every morning FORGE tells you exactly what to do — train, eat, supplement, recover — and proves
          progress with honest projections. Confirm a few things to start.
        </p>
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field
          label="Current body weight (lb)"
          hint="Last recorded: 140 lb. This becomes your first weigh-in."
        >
          <NumberInput value={weight} onChange={setWeight} step={0.2} aria-label="Current body weight" />
        </Field>
        <Field label="Program start date">
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <button
          className="btn-primary w-full"
          disabled={!weight || !name || !start}
          onClick={async () => {
            await db.profile.update('me', { name, startDate: start });
            const existing = await db.weights.where('date').equals(today).count();
            if (!existing && weight) await logWeight(today, weight, 'Start weight');
            if (weight) await setSetting('startWeightLb', weight);
            await setSetting('onboarded', true);
          }}
        >
          Let’s forge
        </button>
      </div>
    </Sheet>
  );
}

// ── Reminder scheduler (local only) ──────────────────────────────────────────

interface Reminder {
  id: string;
  at: number;
  title: string;
  body: string;
  to: string;
  when?: () => boolean;
}

function inQuiet(min: number, start: string, end: string): boolean {
  const s = parseHHMM(start);
  const e = parseHHMM(end);
  return s > e ? min >= s || min < e : min >= s && min < e;
}

export function Reminders() {
  const core = useCore();
  const { today, nowMin } = useClock();
  const toast = useUI((s) => s.toast);
  useEffect(() => {
    if (!core || !core.settings.onboarded || !core.settings.reminders.enabled) return;
    const r = core.settings.reminders;
    const todayLogs = core.foodLogs.filter((l) => l.date === today);
    const hasShake = todayLogs.some(isShakeLog);
    const day = programDayFor(core, today);
    const training = day && day.focus !== 'rest';
    const wd = weekday(today);
    const list: Reminder[] = [
      {
        id: 'weigh',
        at: parseHHMM(r.weighIn),
        title: 'Weigh-in + breakfast stack',
        body: 'Weigh, then D3+K2, multi, fish oil and creatine with breakfast.',
        to: '/',
        when: () => !core.weights.some((w) => w.date === today),
      },
      {
        id: 'shake',
        at: parseHHMM(r.shake),
        title: 'Shake time',
        body: `${defaultShakeKcal(core, today)} kcal shake — the #1 thing that keeps weight moving.`,
        to: '/fuel/shakes',
        when: () => !hasShake,
      },
      {
        id: 'shake2',
        at: parseHHMM(r.shakeEscalate),
        title: 'Shake still not logged',
        body: 'Grab the no-blender version if you’re short on time.',
        to: '/fuel/shakes',
        when: () => !hasShake,
      },
      {
        id: 'pre',
        at: parseHHMM(core.settings.workoutTime) - 45,
        title: 'Pre-workout',
        body: `Citrulline malate 6–8 g now — ${day?.name ?? 'session'} at ${fmtMinutes(parseHHMM(core.settings.workoutTime))}.`,
        to: '/supplements',
        when: () => !!training,
      },
      {
        id: 'meals',
        at: parseHHMM(r.mealLog),
        title: 'Log your meals',
        body: 'Close the fuel ring before bed.',
        to: '/fuel',
      },
      {
        id: 'night',
        at: parseHHMM(r.windDown),
        title: 'Magnesium + wind-down',
        body: 'Magnesium glycinate, screens down, aim for 8–9 h.',
        to: '/recover',
      },
      {
        id: 'review',
        at: parseHHMM(r.reviewTime),
        title: 'Weekly review is ready',
        body: 'Adherence, trend, PRs and 3 recommendations.',
        to: '/insights',
        when: () => wd === r.reviewDay,
      },
      {
        id: 'photo',
        at: parseHHMM('09:00'),
        title: 'Progress photo day',
        body: 'Front, side, back — same light, same spot.',
        to: '/body?tab=photos',
        when: () => wd === r.photoDay,
      },
      {
        id: 'lab',
        at: parseHHMM('09:00'),
        title: 'Fasted lipid panel due',
        body: '10–12 h fast, water only.',
        to: '/health',
        when: () => today >= core.settings.labReminderDate,
      },
    ];
    void (async () => {
      for (const rem of list) {
        if (nowMin < rem.at || nowMin > rem.at + 120) continue;
        if (inQuiet(nowMin, r.quietStart, r.quietEnd)) continue;
        if (rem.when && !rem.when()) continue;
        const key = `fired:${today}:${rem.id}`;
        if (await getKV(key, false)) continue;
        await setKV(key, true);
        const sent = document.visibilityState === 'hidden' && (await notify(rem.title, rem.body));
        if (!sent)
          toast({
            tone: rem.id === 'shake2' ? 'warn' : 'info',
            title: rem.title,
            body: rem.body,
            action: { label: 'Open', to: rem.to },
          });
      }
      // Housekeeping: drop fired flags older than a week.
      const old = addDays(today, -7);
      await db.settings.filter((s) => s.key.startsWith('fired:') && s.key.slice(6, 16) < old).delete();
    })();
  }, [core, today, nowMin, toast]);
  return null;
}

export function NotifyPermissionButton() {
  const [perm, setPerm] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  if (perm === 'unsupported')
    return (
      <span className="text-xs text-faint">
        Notifications unsupported here — in-app banners are used instead.
      </span>
    );
  if (perm === 'granted') return <span className="chip !text-ok">Notifications on</span>;
  return (
    <button
      className={cx('btn-ghost', perm === 'denied' && 'opacity-50')}
      disabled={perm === 'denied'}
      onClick={async () => setPerm(await Notification.requestPermission())}
    >
      <Icon name="bell" size={18} /> {perm === 'denied' ? 'Blocked in browser' : 'Enable notifications'}
    </button>
  );
}
