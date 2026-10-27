import { motion } from 'framer-motion';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { useShakeLogger } from '@/components/QuickAdd';
import { Heatmap, StreakFlame } from '@/components/signature';
import { Banner, Card, PageHeader, PageSkeleton, SectionHeader, Stepper, cx } from '@/components/ui';
import { lastNDays } from '@/engine/dates';
import { useClock, useCore } from '@/hooks/useForge';
import { effectiveTargets, isBigShake, shakeDaysOf, streaks } from '@/lib/derive';

export default function ShakeLab() {
  const core = useCore();
  const { today } = useClock();
  const nav = useNavigate();
  const logIt = useShakeLogger();
  const [servings, setServings] = useState<Record<string, number>>({});
  if (!core) return <PageSkeleton />;
  const cut = effectiveTargets(core, today).phase?.type === 'cut';
  const bigToday = core.foodLogs.filter((l) => l.date === today && isBigShake(l)).length;
  const days = shakeDaysOf(core.foodLogs);
  const heat = new Map(
    lastNDays(today, 91)
      .filter((d) => days.has(d))
      .map((d) => [d, 1]),
  );
  const st = streaks(core, today);

  return (
    <div>
      <PageHeader
        title="Shake lab"
        sub="One big shake a day — the engine of the bulk"
        back={() => nav('/fuel')}
        right={<StreakFlame days={st.shake} />}
      />
      {bigToday >= 1 && (
        <Banner
          tone="warn"
          icon="warning"
          title="Big shake already logged today"
          body="You’re GI-sensitive: max 1 big shake/day. Another will be logged with a warning."
        />
      )}
      {cut && (
        <Banner
          tone="info"
          icon="info"
          title="Cut phase — lean shake replaces the big shake"
          body="The Plan Fitter swaps it automatically."
        />
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {core.shakes.map((s, i) => {
          const sv = servings[s.id] ?? 1;
          return (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card
                className={cx('flex h-full flex-col', s.lean && !cut && 'opacity-70')}
                glow={s.lean ? '#39c77a' : '#f0a030'}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold">{s.name}</h3>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {s.giFriendly && <span className="chip !text-ok">GI-friendly</span>}
                      {!s.needsBlender && <span className="chip !text-cyan">No blender</span>}
                      {s.kcal >= 900 && <span className="chip !text-warn">Big · 1/day</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-2xl font-bold grad-text">{Math.round(s.kcal * sv)}</div>
                    <div className="text-[11px] text-mute">kcal</div>
                  </div>
                </div>
                <div className="num mt-2 grid grid-cols-3 gap-1 text-center text-xs">
                  <div className="rounded-lg bg-white/5 py-1.5">
                    <b>{Math.round(s.p * sv)}</b> P
                  </div>
                  <div className="rounded-lg bg-white/5 py-1.5">
                    <b>{Math.round(s.c * sv)}</b> C
                  </div>
                  <div className="rounded-lg bg-white/5 py-1.5">
                    <b>{Math.round(s.f * sv)}</b> F
                  </div>
                </div>
                <ul className="mt-3 flex-1 space-y-0.5 text-xs text-mute">
                  {s.ingredients.map((x) => (
                    <li key={x}>· {x}</li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-faint">{s.note}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <Stepper
                    value={sv}
                    step={0.25}
                    min={0.25}
                    onChange={(v) => setServings({ ...servings, [s.id]: v })}
                    label={`${s.name} servings`}
                    format={(v) => `×${v}`}
                  />
                  <button className="btn-primary px-5" onClick={() => logIt(s, today, sv)}>
                    <Icon name="plus" size={18} /> Log
                  </button>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>
      <SectionHeader title="Shake consistency" sub="Last 13 weeks" />
      <Card>
        <Heatmap values={heat} end={today} color="240,160,48" label="Shake days heatmap" />
      </Card>
    </div>
  );
}
