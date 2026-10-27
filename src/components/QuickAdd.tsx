import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { addNote, addWater, logShake, logWeight } from '@/db/actions';
import { db } from '@/db/db';
import { byShakeOrder } from '@/db/seed/nutrition';
import type { Shake } from '@/db/types';
import type { DateKey } from '@/engine/dates';
import { useClock, useCore, useUnits } from '@/hooks/useForge';
import { fittedPlan } from '@/lib/derive';
import { haptic } from '@/lib/fx';
import { useUI, type QuickAddKind } from '@/store/ui';
import { FoodPicker } from './FoodPicker';
import { Icon, type IconName } from './Icon';
import { Sheet, Stepper, cx } from './ui';

export function useShakeLogger() {
  const toast = useUI((s) => s.toast);
  return async (shake: Shake, date: DateKey, servings = 1) => {
    const { giWarning } = await logShake(shake, date, servings);
    haptic(20);
    if (giWarning) {
      toast({
        tone: 'warn',
        title: 'Second big shake today',
        body: 'You’re GI-sensitive to mass-gainer shakes — max 1 big shake/day is the rule. Logged anyway.',
      });
    } else {
      toast({
        tone: 'good',
        title: `${shake.name} shake logged`,
        body: `+${Math.round(shake.kcal * servings)} kcal · ${Math.round(shake.p * servings)} g protein`,
      });
    }
  };
}

const MENU: { kind: QuickAddKind; label: string; icon: IconName; color: string }[] = [
  { kind: 'weight', label: 'Weight', icon: 'scale', color: 'var(--body)' },
  { kind: 'shake', label: 'Shake', icon: 'shake', color: 'var(--fuel)' },
  { kind: 'meal', label: 'Meal', icon: 'fuel', color: 'var(--fuel-2)' },
  { kind: 'water', label: 'Water', icon: 'drop', color: 'var(--cyan)' },
  { kind: 'note', label: 'Note', icon: 'note', color: 'var(--recover-2)' },
];

function WeightForm({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const u = useUnits();
  const last = useLiveQuery(() => db.weights.orderBy('date').last());
  const [v, setV] = useState<number | null>(null);
  const toast = useUI((s) => s.toast);
  useEffect(() => {
    if (v === null && last !== undefined) setV(Math.round(u.toD(last?.lb ?? 140) * 10) / 10);
  }, [last, v, u]);
  if (v === null) return null;
  return (
    <div className="space-y-5">
      <div className="flex justify-center">
        <Stepper big value={v} onChange={setV} step={0.2} label="Body weight" format={(x) => x.toFixed(1)} />
      </div>
      <p className="text-center text-xs text-mute">{u.unit} · morning, after the bathroom, before food</p>
      <button
        className="btn-primary w-full"
        onClick={async () => {
          await logWeight(date, u.fromD(v));
          haptic(15);
          toast({
            tone: 'good',
            title: `Logged ${v.toFixed(1)} ${u.unit}`,
            body: 'Trend line and projection updated.',
          });
          onDone();
        }}
      >
        Save weight
      </button>
    </div>
  );
}

function ShakeForm({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const shakes = useLiveQuery(async () => (await db.shakes.toArray()).sort(byShakeOrder));
  const logIt = useShakeLogger();
  return (
    <ul className="space-y-2">
      {shakes?.map((s) => (
        <li key={s.id}>
          <button
            className="glass flex w-full items-center justify-between gap-3 p-3 text-left"
            onClick={async () => {
              await logIt(s, date);
              onDone();
            }}
          >
            <span>
              <span className="block font-semibold">{s.name}</span>
              <span className="num text-xs text-mute">
                {s.kcal} kcal · {s.p} g protein
              </span>
              {s.giFriendly && <span className="ml-2 text-[11px] text-ok">GI-friendly</span>}
              {!s.needsBlender && <span className="ml-2 text-[11px] text-cyan">no blender</span>}
            </span>
            <Icon name="plus" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function WaterForm({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const toast = useUI((s) => s.toast);
  return (
    <div className="grid grid-cols-3 gap-2">
      {[12, 16, 24].map((oz) => (
        <button
          key={oz}
          className="glass flex flex-col items-center gap-1 py-5"
          onClick={async () => {
            await addWater(date, oz);
            haptic(10);
            toast({ tone: 'info', title: `+${oz} oz water` });
            onDone();
          }}
        >
          <Icon name="drop" className="text-cyan" />
          <span className="num text-lg font-bold">+{oz}</span>
          <span className="text-[11px] text-mute">oz</span>
        </button>
      ))}
    </div>
  );
}

function NoteForm({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const all = ['GI', 'soreness', 'sleep', 'physician', 'general'];
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        await addNote({ date, text: text.trim(), tags: tags.length ? tags : ['general'], done: false });
        onDone();
      }}
    >
      <textarea
        className="input min-h-[120px] py-2"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="How do you feel? GI symptoms, soreness, anything…"
        aria-label="Note"
      />
      <div className="flex flex-wrap gap-1.5">
        {all.map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={tags.includes(t)}
            onClick={() => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}
            className={cx('chip !py-2', tags.includes(t) && '!border-accent2 !bg-accent2/20 !text-ink')}
          >
            #{t}
          </button>
        ))}
      </div>
      <button className="btn-primary w-full" type="submit">
        Save note
      </button>
    </form>
  );
}

export function QuickAdd() {
  const { quickAdd, openQuickAdd } = useUI();
  const { today } = useClock();
  const core = useCore();
  const close = () => openQuickAdd(null);
  const titles: Record<string, string> = {
    menu: 'Quick add',
    weight: 'Log weight',
    meal: 'Log meal',
    shake: 'Log shake',
    water: 'Water',
    note: 'Note',
  };
  return (
    <Sheet open={quickAdd !== null} onClose={close} title={quickAdd ? titles[quickAdd] : ''}>
      {quickAdd === 'menu' && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {MENU.map((m) => (
            <button
              key={m.kind}
              className="glass flex flex-col items-center gap-2 py-5 transition active:scale-95"
              onClick={() => openQuickAdd(m.kind)}
            >
              <span style={{ color: m.color }}>
                <Icon name={m.icon} size={26} />
              </span>
              <span className="text-sm font-semibold">{m.label}</span>
            </button>
          ))}
        </div>
      )}
      {quickAdd === 'weight' && <WeightForm date={today} onDone={close} />}
      {quickAdd === 'shake' && <ShakeForm date={today} onDone={close} />}
      {quickAdd === 'meal' && (
        <FoodPicker date={today} plan={core ? fittedPlan(core, today) : null} onDone={close} />
      )}
      {quickAdd === 'water' && <WaterForm date={today} onDone={close} />}
      {quickAdd === 'note' && <NoteForm date={today} onDone={close} />}
    </Sheet>
  );
}
