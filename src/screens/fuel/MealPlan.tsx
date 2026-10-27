import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Card, PageHeader, PageSkeleton, Sheet, cx } from '@/components/ui';
import { db } from '@/db/db';
import { SLOT_LABEL } from '@/db/seed/nutrition';
import type { PlanSlot } from '@/db/types';
import { addDays, fmtKey, weekday } from '@/engine/dates';
import { similarMeals } from '@/engine/fitter';
import { useClock, useCore } from '@/hooks/useForge';
import { effectiveTargets, fittedPlan } from '@/lib/derive';
import { useUI } from '@/store/ui';

export default function MealPlan() {
  const core = useCore();
  const { today } = useClock();
  const nav = useNavigate();
  const toast = useUI((s) => s.toast);
  const [offset, setOffset] = useState(0);
  const [swap, setSwap] = useState<PlanSlot | null>(null);
  if (!core) return <PageSkeleton />;
  const date = addDays(today, offset);
  const fit = fittedPlan(core, date);
  const t = effectiveTargets(core, date);
  const pool = core.mealPlan.flatMap((d) => d.slots);

  const doSwap = async (replacement: PlanSlot) => {
    if (!swap) return;
    const day = core.mealPlan.find((d) => d.weekday === weekday(date));
    if (!day) return;
    await db.mealPlan.put({
      ...day,
      slots: day.slots.map((s) => (s.slot === swap.slot ? { ...replacement, core: s.core } : s)),
    });
    toast({
      tone: 'good',
      title: `Swapped ${SLOT_LABEL[swap.slot]}`,
      body: `${fmtKey(date, 'EEEE')}s now: ${replacement.name}`,
    });
    setSwap(null);
  };

  return (
    <div>
      <PageHeader
        title="Meal plan"
        sub="Plan Fitter picks flex slots + portions to land within ±100 kcal"
        back={() => nav('/fuel')}
      />
      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
        {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d, i) => (
          <button
            key={d}
            onClick={() => setOffset(i)}
            className={cx(
              'chip shrink-0 flex-col !gap-0 !rounded-2xl !px-4 !py-2',
              i === offset && '!border-accent2 !bg-accent2/20 !text-ink',
            )}
          >
            <span className="text-[10px] uppercase">{i === 0 ? 'Today' : fmtKey(d, 'EEE')}</span>
            <span className="num font-semibold">{fmtKey(d, 'd')}</span>
          </button>
        ))}
      </div>
      {fit && (
        <>
          <Card className="mb-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="label">Target</div>
              <div className="num text-lg font-bold">{t.kcal.toLocaleString()}</div>
            </div>
            <div>
              <div className="label">Plan</div>
              <div className="num text-lg font-bold">{fit.totals.kcal.toLocaleString()}</div>
            </div>
            <div>
              <div className="label">Δ</div>
              <div
                className={cx('num text-lg font-bold', Math.abs(fit.delta) <= 100 ? 'text-ok' : 'text-warn')}
              >
                {fit.delta >= 0 ? '+' : ''}
                {fit.delta}
              </div>
            </div>
            <div className="col-span-3 flex flex-wrap justify-center gap-1.5 text-xs">
              <span className="chip num">
                P {fit.totals.p} / {fit.proteinTarget} g {fit.proteinOk ? '✓' : '⚠'}
              </span>
              <span className="chip num">C {fit.totals.c} g</span>
              <span className="chip num">F {fit.totals.f} g</span>
              <span className="chip num">portions ×{fit.scale.toFixed(2)}</span>
              {fit.swappedShake && <span className="chip !text-ok">lean shake (cut)</span>}
            </div>
          </Card>
          <div className="space-y-2">
            {fit.slots.map((s) => (
              <Card key={s.slot + s.name} className={cx('!p-3', !s.included && 'opacity-50')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="label">{SLOT_LABEL[s.slot]}</span>
                      <span
                        className={cx(
                          'rounded px-1.5 text-[10px] font-bold uppercase',
                          s.core
                            ? 'bg-white/10 text-mute'
                            : s.included
                              ? 'bg-ok/20 text-ok'
                              : 'bg-white/5 text-faint',
                        )}
                      >
                        {s.core ? 'core' : s.included ? 'flex · in' : 'flex · out'}
                      </span>
                    </div>
                    <div className="mt-0.5 font-semibold">{s.name}</div>
                    <div className="mt-0.5 text-xs text-mute">{s.items.join(' · ')}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="num font-semibold">{s.included ? s.scaled.kcal : s.kcal}</div>
                    <div className="num text-[11px] text-mute">{s.included ? s.scaled.p : s.p} g P</div>
                    {s.slot !== 'shake' && (
                      <button
                        className="mt-1 inline-flex min-h-[32px] items-center gap-1 text-xs text-cyan"
                        onClick={() => setSwap(s)}
                        aria-label={`Swap ${s.name}`}
                      >
                        <Icon name="swap" size={14} /> Swap
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
      <Sheet
        open={swap !== null}
        onClose={() => setSwap(null)}
        title={`Swap ${swap ? SLOT_LABEL[swap.slot] : ''}`}
      >
        <p className="mb-3 text-xs text-mute">
          Closest macros from the rest of the week. Replaces this slot on every {fmtKey(date, 'EEEE')}.
        </p>
        <ul className="space-y-2">
          {swap &&
            similarMeals(swap, pool).map((m) => (
              <li key={m.name}>
                <button
                  className="glass flex w-full items-center justify-between p-3 text-left"
                  onClick={() => doSwap(m)}
                >
                  <span>
                    <span className="block text-sm font-semibold">{m.name}</span>
                    <span className="num text-xs text-mute">
                      {m.kcal} kcal · {m.p}P {m.c}C {m.f}F{' '}
                      <span className="text-faint">
                        (was {swap.kcal} · {swap.p}P)
                      </span>
                    </span>
                  </span>
                  <Icon name="swap" size={16} />
                </button>
              </li>
            ))}
        </ul>
      </Sheet>
    </div>
  );
}
