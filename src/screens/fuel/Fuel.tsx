import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FoodPicker } from '@/components/FoodPicker';
import { Icon, type IconName } from '@/components/Icon';
import {
  Banner,
  Bar,
  Card,
  CountUp,
  PageHeader,
  PageSkeleton,
  Ring,
  SectionHeader,
  Sheet,
  cx,
} from '@/components/ui';
import { addWater, deleteFood, logFood } from '@/db/actions';
import { LOW_APPETITE_OPTIONS, SLOT_LABEL, SLOT_TIME } from '@/db/seed/nutrition';
import { SLOT_NAMES, type SlotName } from '@/db/types';
import { lowAppetitePlan } from '@/engine/fitter';
import { useClock, useCore } from '@/hooks/useForge';
import { effectiveTargets, fittedPlan, programDayFor, sumMacros } from '@/lib/derive';
import { haptic } from '@/lib/fx';
import { useUI } from '@/store/ui';

const LINKS: { to: string; label: string; icon: IconName; color: string }[] = [
  { to: '/fuel/shakes', label: 'Shake lab', icon: 'shake', color: 'var(--fuel)' },
  { to: '/fuel/plan', label: 'Meal plan', icon: 'list', color: 'var(--fuel-2)' },
  { to: '/fuel/grocery', label: 'Grocery', icon: 'cart', color: 'var(--cyan)' },
  { to: '/supplements', label: 'Supplements', icon: 'pill', color: 'var(--recover-2)' },
];

export default function Fuel() {
  const core = useCore();
  const { today } = useClock();
  const toast = useUI((s) => s.toast);
  const [pick, setPick] = useState<SlotName | null>(null);
  const [lowApp, setLowApp] = useState(false);
  if (!core) return <PageSkeleton />;
  const t = effectiveTargets(core, today);
  const logs = core.foodLogs.filter((l) => l.date === today).sort((a, b) => a.loggedAt - b.loggedAt);
  const tot = sumMacros(logs);
  const plan = fittedPlan(core, today);
  const water = core.hydration.find((h) => h.date === today)?.oz ?? 0;
  const waterTarget = core.settings.hydrationTargetOz;
  const training = programDayFor(core, today)?.focus !== 'rest';
  const diff = tot.kcal - t.kcal;
  const remaining = Math.max(0, t.kcal - tot.kcal);
  const lowPicks = lowAppetitePlan(remaining, LOW_APPETITE_OPTIONS);

  return (
    <div>
      <PageHeader title="Fuel" sub={`${t.phase?.name ?? ''} · target ${t.kcal.toLocaleString()} kcal`} />
      <Card className="!p-5" glow="#f0a030">
        <div className="flex items-center gap-5">
          <Ring value={tot.kcal / t.kcal} size={128} stroke={12} color="url(#ring-fuel)" label="Calories">
            <div className="text-center">
              <CountUp value={tot.kcal} className="block text-2xl font-bold" />
              <span className="text-[11px] text-mute">of {t.kcal.toLocaleString()}</span>
            </div>
          </Ring>
          <div className="flex-1 space-y-2.5">
            {(
              [
                ['Protein', tot.p, t.protein, '#e94560'],
                ['Carbs', tot.c, t.carbs, '#f0a030'],
                ['Fat', tot.f, t.fat, '#7f77dd'],
              ] as const
            ).map(([n, v, target, c]) => (
              <div key={n}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-mute">{n}</span>
                  <span className="num">
                    {Math.round(v)} / {target} g
                  </span>
                </div>
                <Bar value={v / target} color={c} label={`${n} progress`} />
              </div>
            ))}
            <span className={cx('chip num', diff >= 0 ? '!text-ok' : '!text-warn')}>
              {diff >= 0 ? `Surplus hit · +${diff}` : `${Math.abs(diff).toLocaleString()} kcal to go`}
            </span>
          </div>
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {LINKS.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="glass flex flex-col items-center gap-1.5 py-3 text-center text-[11px] font-semibold"
          >
            <span style={{ color: l.color }}>
              <Icon name={l.icon} size={22} />
            </span>
            {l.label}
          </Link>
        ))}
      </div>

      <div className="mt-3">
        <button className="btn-ghost w-full" onClick={() => setLowApp(true)}>
          <Icon name="drop" size={18} /> Not hungry — re-plan with liquid calories
        </button>
      </div>

      <SectionHeader
        title="Meals"
        sub={
          plan
            ? `Plan fitted to ${plan.target.toLocaleString()} kcal (${plan.delta >= 0 ? '+' : ''}${plan.delta}) · portions ×${plan.scale.toFixed(2)}`
            : undefined
        }
      />
      <div className="space-y-2">
        {SLOT_NAMES.map((slot) => {
          const items = logs.filter((l) => l.slot === slot);
          const planned = plan?.slots.find((s) => s.slot === slot);
          const sum = sumMacros(items);
          return (
            <Card key={slot} className="!p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-semibold">{SLOT_LABEL[slot]}</span>
                    <span className="text-[11px] text-faint">{SLOT_TIME[slot]}</span>
                    {planned && !planned.core && (
                      <span
                        className={cx(
                          'text-[10px] font-semibold uppercase',
                          planned.included ? 'text-ok' : 'text-faint',
                        )}
                      >
                        {planned.included ? 'flex · in' : 'flex · skip'}
                      </span>
                    )}
                  </div>
                  {items.length === 0 && planned && (
                    <div className="truncate text-xs text-mute">
                      Plan: {planned.name} · {planned.included ? planned.scaled.kcal : planned.kcal} kcal
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {items.length === 0 && planned && slot !== 'shake' && (
                    <button
                      className="btn-ghost !min-h-[40px] px-3 text-xs"
                      onClick={async () => {
                        await logFood({
                          date: today,
                          slot,
                          name: planned.name,
                          source: 'plan',
                          ...(planned.included ? planned.scaled : planned),
                        });
                        haptic(15);
                      }}
                    >
                      <Icon name="check" size={16} /> Plan
                    </button>
                  )}
                  {slot === 'shake' && items.length === 0 && (
                    <Link to="/fuel/shakes" className="btn-ghost !min-h-[40px] px-3 text-xs">
                      Shake lab
                    </Link>
                  )}
                  <button
                    className="btn-ghost h-10 w-10 p-0"
                    aria-label={`Add food to ${SLOT_LABEL[slot]}`}
                    onClick={() => setPick(slot)}
                  >
                    <Icon name="plus" size={18} />
                  </button>
                </div>
              </div>
              {items.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {items.map((l) => (
                    <li
                      key={l.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-2.5 py-1.5 text-sm"
                    >
                      <span className="truncate">{l.name}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="num text-xs text-mute">
                          {l.kcal} · {l.p}P {l.c}C {l.f}F
                        </span>
                        <button
                          className="text-faint hover:text-bad"
                          aria-label={`Delete ${l.name}`}
                          onClick={() => {
                            void deleteFood(l.id);
                            toast({ tone: 'info', title: 'Removed' });
                          }}
                        >
                          <Icon name="x" size={14} />
                        </button>
                      </span>
                    </li>
                  ))}
                  {items.length > 1 && (
                    <li className="num px-2.5 text-right text-[11px] text-faint">{sum.kcal} kcal</li>
                  )}
                </ul>
              )}
            </Card>
          );
        })}
      </div>

      <SectionHeader
        title="Hydration"
        sub={`${(water / 33.8).toFixed(1)} L of ${(waterTarget / 33.8).toFixed(1)} L`}
      />
      <Card className="flex items-center gap-4">
        <Ring value={water / waterTarget} size={76} stroke={8} color="url(#ring-recover)" label="Hydration">
          <span className="num text-sm font-bold">
            {water}
            <span className="text-[10px] text-mute">oz</span>
          </span>
        </Ring>
        <div className="flex-1">
          <div className="flex gap-2">
            <button
              className="btn-primary flex-1"
              onClick={() => {
                void addWater(today, 12);
                haptic(10);
              }}
            >
              <Icon name="drop" size={18} /> +12 oz
            </button>
            <button
              className="btn-ghost w-14"
              onClick={() => void addWater(today, -12)}
              aria-label="Remove 12 oz"
            >
              −12
            </button>
          </div>
          {training && (
            <p className="mt-2 text-xs text-warn">
              Training day — add a pinch of Celtic sea salt to a bottle.
            </p>
          )}
        </div>
      </Card>

      <Sheet open={pick !== null} onClose={() => setPick(null)} title="Log food">
        {pick && <FoodPicker date={today} slot={pick} plan={plan} onDone={() => setPick(null)} />}
      </Sheet>

      <Sheet open={lowApp} onClose={() => setLowApp(false)} title="Low-appetite re-plan">
        <div className="space-y-3">
          <Banner
            tone="info"
            icon="drop"
            title={`${remaining.toLocaleString()} kcal left today`}
            body="Liquid calories first — they’re easiest to get down. Sip over an hour if needed."
          />
          <ul className="space-y-2">
            {lowPicks.map((o) => (
              <li key={o.name}>
                <button
                  className="glass flex w-full items-center justify-between p-3 text-left"
                  onClick={async () => {
                    await logFood({
                      date: today,
                      slot: o.liquid ? 'shake' : 'night',
                      name: o.name,
                      source: 'manual',
                      kcal: o.kcal,
                      p: o.p,
                      c: o.c,
                      f: o.f,
                    });
                    haptic(15);
                    toast({ tone: 'good', title: `Logged ${o.name}` });
                  }}
                >
                  <span>
                    <span className="block text-sm font-semibold">{o.name}</span>
                    <span className="num text-xs text-mute">
                      {o.kcal} kcal · {o.p} g protein {o.liquid ? '· liquid' : ''}
                    </span>
                  </span>
                  <Icon name="plus" />
                </button>
              </li>
            ))}
            {!lowPicks.length && <p className="text-sm text-ok">You’ve hit today’s calories — nice.</p>}
          </ul>
          {lowPicks.some((p) => p.kcal >= 900) && (
            <p className="text-xs text-warn">
              Reminder: max 1 big shake/day (GI). Skip the shake option if you already had one.
            </p>
          )}
        </div>
      </Sheet>
    </div>
  );
}
