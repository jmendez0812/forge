import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Card, PageHeader, PageSkeleton, SectionHeader, cx } from '@/components/ui';
import { setKV } from '@/db/actions';
import { addDays, fmtKey } from '@/engine/dates';
import { buildGroceryList, fmtQty } from '@/engine/grocery';
import { useClock, useCore, useKV } from '@/hooks/useForge';
import { fittedPlan } from '@/lib/derive';
import { haptic } from '@/lib/fx';

export default function Grocery() {
  const core = useCore();
  const { today } = useClock();
  const nav = useNavigate();
  const key = `grocery:${today}`;
  const ticked = useKV<string[]>(key, []);
  const list = useMemo(() => {
    if (!core) return [];
    const lists: string[][] = [];
    for (let i = 0; i < 7; i++) {
      const fit = fittedPlan(core, addDays(today, i));
      if (!fit) continue;
      for (const s of fit.slots) if (s.included) lists.push(s.items);
    }
    return buildGroceryList(lists);
  }, [core, today]);
  if (!core) return <PageSkeleton />;
  const total = list.reduce((a, g) => a + g.items.length, 0);
  const toggle = (k: string) => {
    haptic(8);
    void setKV(key, ticked.includes(k) ? ticked.filter((x) => x !== k) : [...ticked, k]);
  };
  return (
    <div>
      <PageHeader
        title="Grocery list"
        sub={`${fmtKey(today)} – ${fmtKey(addDays(today, 6))} · from your fitted plan`}
        back={() => nav('/fuel')}
        right={
          <span className="chip num">
            {ticked.length}/{total}
          </span>
        }
      />
      {list.map((g) => (
        <div key={g.aisle}>
          <SectionHeader title={g.aisle} />
          <Card className="!p-1.5">
            <ul>
              {g.items.map((it) => {
                const on = ticked.includes(it.key);
                return (
                  <li key={it.key}>
                    <button
                      onClick={() => toggle(it.key)}
                      className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2.5 text-left hover:bg-white/5"
                      aria-pressed={on}
                    >
                      <span
                        className={cx(
                          'grid h-6 w-6 shrink-0 place-items-center rounded-lg border',
                          on ? 'border-ok bg-ok text-bg' : 'border-line',
                        )}
                      >
                        {on && <Icon name="check" size={14} strokeWidth={3} />}
                      </span>
                      <span className={cx('flex-1 text-sm capitalize', on && 'text-faint line-through')}>
                        {it.name}
                      </span>
                      <span className="num text-xs text-mute">
                        {fmtQty(it.qty)} {it.unit}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      ))}
      {ticked.length > 0 && (
        <button className="btn-ghost mt-4 w-full" onClick={() => setKV(key, [])}>
          Clear ticks
        </button>
      )}
    </div>
  );
}
