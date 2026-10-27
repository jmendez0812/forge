import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { logFood } from '@/db/actions';
import { db } from '@/db/db';
import { SLOT_LABEL } from '@/db/seed/nutrition';
import { SLOT_NAMES, type Macros, type SlotName } from '@/db/types';
import type { DateKey } from '@/engine/dates';
import type { FitResult } from '@/engine/fitter';
import { haptic } from '@/lib/fx';
import { useUI } from '@/store/ui';
import { Icon } from './Icon';
import { Field, NumberInput, Segmented, cx } from './ui';

type Tab = 'plan' | 'recent' | 'fav' | 'manual';

function MacroLine({ m }: { m: Macros }) {
  return (
    <span className="num text-xs text-mute">
      {m.kcal} kcal · {m.p}P {m.c}C {m.f}F
    </span>
  );
}

export function FoodPicker({
  date,
  slot: initialSlot,
  plan,
  onDone,
}: {
  date: DateKey;
  slot?: SlotName;
  plan: FitResult | null;
  onDone: () => void;
}) {
  const [slot, setSlot] = useState<SlotName>(initialSlot ?? 'breakfast');
  const [tab, setTab] = useState<Tab>('plan');
  const toast = useUI((s) => s.toast);
  const recent = useLiveQuery(async () => {
    const logs = await db.foodLogs.orderBy('date').reverse().limit(200).toArray();
    const seen = new Set<string>();
    return logs.filter((l) => l.source !== 'shake' && !seen.has(l.name) && seen.add(l.name)).slice(0, 12);
  });
  const foods = useLiveQuery(() => db.foods.toArray());
  const favs = useMemo(() => foods?.filter((f) => f.favorite) ?? [], [foods]);
  const [manual, setManual] = useState({
    name: '',
    kcal: null as number | null,
    p: null as number | null,
    c: null as number | null,
    f: null as number | null,
  });

  const add = async (name: string, m: Macros, source: 'plan' | 'manual' = 'manual') => {
    await logFood({
      date,
      slot,
      name,
      source,
      kcal: Math.round(m.kcal),
      p: Math.round(m.p),
      c: Math.round(m.c),
      f: Math.round(m.f),
    });
    haptic(15);
    toast({
      tone: 'good',
      title: `Logged ${name}`,
      body: `${Math.round(m.kcal)} kcal · ${SLOT_LABEL[slot]}`,
    });
    onDone();
  };

  const planSlots = plan?.slots ?? [];
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {SLOT_NAMES.map((s) => (
          <button
            key={s}
            onClick={() => setSlot(s)}
            className={cx('chip shrink-0 !py-2', slot === s && '!border-accent2 !bg-accent2/20 !text-ink')}
          >
            {SLOT_LABEL[s]}
          </button>
        ))}
      </div>
      <Segmented
        label="Food source"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'plan', label: 'Plan' },
          { value: 'recent', label: 'Recent' },
          { value: 'fav', label: 'Favorites' },
          { value: 'manual', label: 'Manual' },
        ]}
      />
      {tab === 'plan' && (
        <ul className="space-y-2">
          {planSlots
            .filter((s) => s.slot === slot)
            .map((s) => (
              <li key={s.name}>
                <button
                  className="glass flex w-full items-center justify-between gap-3 p-3 text-left"
                  onClick={() => add(s.name, s.included ? s.scaled : s, 'plan')}
                >
                  <span>
                    <span className="block text-sm font-semibold">{s.name}</span>
                    <MacroLine m={s.included ? s.scaled : s} />
                    {plan && plan.scale !== 1 && s.included && (
                      <span className="ml-2 text-[11px] text-cyan">portion ×{plan.scale.toFixed(2)}</span>
                    )}
                  </span>
                  <Icon name="plus" />
                </button>
              </li>
            ))}
          {!planSlots.some((s) => s.slot === slot) && (
            <p className="text-sm text-mute">No plan meal for this slot today.</p>
          )}
        </ul>
      )}
      {tab === 'recent' && (
        <ul className="space-y-2">
          {(recent ?? []).map((l) => (
            <li key={l.id}>
              <button
                className="glass flex w-full items-center justify-between p-3 text-left"
                onClick={() => add(l.name, l)}
              >
                <span>
                  <span className="block text-sm font-semibold">{l.name}</span>
                  <MacroLine m={l} />
                </span>
                <Icon name="plus" />
              </button>
            </li>
          ))}
          {recent?.length === 0 && (
            <p className="text-sm text-mute">Nothing logged yet — recent foods show up here.</p>
          )}
        </ul>
      )}
      {tab === 'fav' && (
        <ul className="space-y-2">
          {(foods ?? [])
            .sort((a, b) => Number(b.favorite) - Number(a.favorite))
            .slice(0, 40)
            .map((f) => (
              <li key={f.id} className="glass flex items-center gap-2 p-2 pl-3">
                <button className="flex-1 text-left" onClick={() => add(f.name, f)}>
                  <span className="block text-sm font-semibold">{f.name}</span>
                  <MacroLine m={f} /> <span className="text-[11px] text-faint">· {f.serving}</span>
                </button>
                <button
                  className={cx('btn-ghost h-10 w-10 p-0', f.favorite && '!text-warn')}
                  aria-label={f.favorite ? 'Unfavorite' : 'Favorite'}
                  aria-pressed={f.favorite}
                  onClick={() => db.foods.update(f.id, { favorite: !f.favorite })}
                >
                  <Icon name="heart" size={18} fill={f.favorite ? 'currentColor' : 'none'} />
                </button>
              </li>
            ))}
          {favs.length === 0 && (
            <p className="text-xs text-faint">Tap the heart to pin favorites to the top.</p>
          )}
        </ul>
      )}
      {tab === 'manual' && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!manual.name || manual.kcal === null) return;
            const m = { kcal: manual.kcal, p: manual.p ?? 0, c: manual.c ?? 0, f: manual.f ?? 0 };
            void db.foods.add({
              id: `custom-${Date.now()}`,
              name: manual.name,
              ...m,
              serving: '1 serving',
              favorite: false,
            });
            void add(manual.name, m);
          }}
        >
          <Field label="Food">
            <input
              className="input"
              value={manual.name}
              onChange={(e) => setManual({ ...manual, name: e.target.value })}
              placeholder="e.g. Chicken burrito"
              required
            />
          </Field>
          <div className="grid grid-cols-4 gap-2">
            {(['kcal', 'p', 'c', 'f'] as const).map((k) => (
              <Field key={k} label={k === 'kcal' ? 'kcal' : k.toUpperCase() + ' g'}>
                <NumberInput
                  value={manual[k]}
                  step={1}
                  onChange={(v) => setManual({ ...manual, [k]: v })}
                  aria-label={k}
                />
              </Field>
            ))}
          </div>
          <button className="btn-primary w-full" type="submit">
            Log food
          </button>
        </form>
      )}
    </div>
  );
}
