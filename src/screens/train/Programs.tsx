import { Reorder, useDragControls } from 'framer-motion';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Card, Field, NumberInput, PageHeader, PageSkeleton, Sheet, cx } from '@/components/ui';
import { db } from '@/db/db';
import { EQUIPMENT, MUSCLES, type Exercise, type ExerciseSlot, type ProgramDay } from '@/db/types';
import { useCore } from '@/hooks/useForge';
import { useUI } from '@/store/ui';

function SlotRow({
  slot,
  ex,
  onChange,
  onRemove,
}: {
  slot: ExerciseSlot;
  ex?: Exercise;
  onChange: (s: ExerciseSlot) => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  const [open, setOpen] = useState(false);
  return (
    <Reorder.Item value={slot} dragListener={false} dragControls={controls} className="glass !rounded-2xl">
      <div className="flex items-center gap-2 p-2.5">
        <button
          className="grid h-11 w-8 cursor-grab touch-none place-items-center text-faint active:cursor-grabbing"
          onPointerDown={(e) => controls.start(e)}
          aria-label={`Drag to reorder ${ex?.name}`}
        >
          <Icon name="drag" />
        </button>
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <div className="truncate text-sm font-semibold">
            {slot.supersetGroup && (
              <span className="mr-1 rounded bg-accent2/20 px-1 text-[10px] text-accent2">
                {slot.supersetGroup}
              </span>
            )}
            {ex?.name ?? slot.exerciseId}
          </div>
          <div className="num text-xs text-mute">
            {slot.sets} × {slot.repRange[0]}–{slot.repRange[1]} · {slot.restSec}s rest ·{' '}
            {slot.startWeight || 'BW'}
          </div>
        </button>
        <button
          className="btn-ghost h-10 w-10 p-0 text-faint hover:text-bad"
          onClick={onRemove}
          aria-label={`Remove ${ex?.name}`}
        >
          <Icon name="trash" size={16} />
        </button>
      </div>
      {open && (
        <div className="grid grid-cols-3 gap-2 border-t border-line p-3 sm:grid-cols-6">
          <Field label="Sets">
            <NumberInput step={1} value={slot.sets} onChange={(v) => v && onChange({ ...slot, sets: v })} />
          </Field>
          <Field label="Min">
            <NumberInput
              step={1}
              value={slot.repRange[0]}
              onChange={(v) => v && onChange({ ...slot, repRange: [v, slot.repRange[1]] })}
            />
          </Field>
          <Field label="Max">
            <NumberInput
              step={1}
              value={slot.repRange[1]}
              onChange={(v) => v && onChange({ ...slot, repRange: [slot.repRange[0], v] })}
            />
          </Field>
          <Field label="Rest s">
            <NumberInput
              step={15}
              value={slot.restSec}
              onChange={(v) => v && onChange({ ...slot, restSec: v })}
            />
          </Field>
          <Field label="Start lb">
            <NumberInput
              step={2.5}
              value={slot.startWeight}
              onChange={(v) => onChange({ ...slot, startWeight: v ?? 0 })}
            />
          </Field>
          <Field label="Superset">
            <input
              className="input"
              maxLength={1}
              value={slot.supersetGroup ?? ''}
              onChange={(e) =>
                onChange({ ...slot, supersetGroup: e.target.value.toUpperCase() || undefined })
              }
              placeholder="—"
            />
          </Field>
        </div>
      )}
    </Reorder.Item>
  );
}

export default function Programs() {
  const core = useCore();
  const nav = useNavigate();
  const toast = useUI((s) => s.toast);
  const [dayId, setDayId] = useState('mon');
  const [picker, setPicker] = useState(false);
  const [custom, setCustom] = useState(false);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState({
    name: '',
    muscle: 'chest' as Exercise['primaryMuscles'][number],
    equipment: 'dumbbell' as Exercise['equipment'],
    compound: false,
  });
  if (!core) return <PageSkeleton />;
  const day = core.programDays.find((d) => d.id === dayId);
  const save = (d: ProgramDay) =>
    db.programDays.put({ ...d, exerciseSlots: d.exerciseSlots.map((s, i) => ({ ...s, order: i })) });

  const addExercise = async (ex: Exercise) => {
    if (!day) return;
    const slot: ExerciseSlot = {
      id: `${day.id}-${Date.now()}`,
      exerciseId: ex.id,
      sets: 3,
      repRange: ex.defaultRepRange,
      restSec: ex.isCompound ? 150 : 75,
      order: day.exerciseSlots.length,
      startWeight: 0,
    };
    await save({ ...day, exerciseSlots: [...day.exerciseSlots, slot] });
    setPicker(false);
  };

  return (
    <div>
      <PageHeader title="Programs" sub="Edit templates · drag to reorder" back={() => nav('/train')} />
      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
        {core.programDays.map((d) => (
          <button
            key={d.id}
            onClick={() => setDayId(d.id)}
            className={cx(
              'chip shrink-0 !py-2',
              d.id === dayId && '!border-accent2 !bg-accent2/20 !text-ink',
            )}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: d.color }} /> {d.short}
          </button>
        ))}
      </div>
      {day && (
        <>
          <Card className="mb-3 grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Day name">
              <input
                className="input"
                value={day.name}
                onChange={(e) => save({ ...day, name: e.target.value })}
              />
            </Field>
            <Field label="Copy this day to">
              <select
                className="input"
                value=""
                onChange={async (e) => {
                  const target = core.programDays.find((d) => d.id === e.target.value);
                  if (!target || !confirm(`Replace ${target.name} with a copy of ${day.name}?`)) return;
                  await db.programDays.put({
                    ...target,
                    name: day.name,
                    short: day.short,
                    focus: day.focus,
                    color: day.color,
                    exerciseSlots: day.exerciseSlots.map((s, i) => ({
                      ...s,
                      id: `${target.id}-${i + 1}-${Date.now()}`,
                    })),
                  });
                  toast({ tone: 'good', title: `Copied to ${fmtWeekday(target.weekday)}` });
                }}
              >
                <option value="">Choose day…</option>
                {core.programDays
                  .filter((d) => d.id !== day.id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {fmtWeekday(d.weekday)} — {d.name}
                    </option>
                  ))}
              </select>
            </Field>
          </Card>
          <Reorder.Group
            axis="y"
            values={day.exerciseSlots}
            onReorder={(slots) => save({ ...day, exerciseSlots: slots })}
            className="space-y-2"
          >
            {day.exerciseSlots.map((s) => (
              <SlotRow
                key={s.id}
                slot={s}
                ex={core.exMap.get(s.exerciseId)}
                onChange={(ns) =>
                  save({ ...day, exerciseSlots: day.exerciseSlots.map((x) => (x.id === ns.id ? ns : x)) })
                }
                onRemove={() =>
                  save({ ...day, exerciseSlots: day.exerciseSlots.filter((x) => x.id !== s.id) })
                }
              />
            ))}
          </Reorder.Group>
          <div className="mt-3 flex gap-2">
            <button className="btn-primary flex-1" onClick={() => setPicker(true)}>
              <Icon name="plus" size={18} /> Add exercise
            </button>
            <button className="btn-ghost flex-1" onClick={() => setCustom(true)}>
              <Icon name="edit" size={18} /> Custom exercise
            </button>
          </div>
        </>
      )}

      <Sheet open={picker} onClose={() => setPicker(false)} title="Add exercise">
        <input
          className="input mb-2"
          placeholder="Search…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search exercises"
          autoFocus
        />
        <ul className="max-h-[55vh] space-y-1 overflow-y-auto">
          {core.exercises
            .filter((e) => e.name.toLowerCase().includes(q.toLowerCase()))
            .map((e) => (
              <li key={e.id}>
                <button
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/5"
                  onClick={() => addExercise(e)}
                >
                  <span>
                    {e.name} <span className="text-xs text-faint">· {e.primaryMuscles.join(', ')}</span>
                  </span>
                  <Icon name="plus" size={16} />
                </button>
              </li>
            ))}
        </ul>
      </Sheet>

      <Sheet open={custom} onClose={() => setCustom(false)} title="Custom exercise">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!draft.name.trim()) return;
            const ex: Exercise = {
              id: `custom-${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
              name: draft.name.trim(),
              primaryMuscles: [draft.muscle],
              secondary: [],
              equipment: draft.equipment,
              isCompound: draft.compound,
              cues: ['Controlled tempo', 'Full range of motion'],
              defaultRepRange: draft.compound ? [6, 10] : [10, 15],
              increment: draft.compound ? 5 : 2.5,
              unit: 'reps',
              custom: true,
            };
            await db.exercises.add(ex);
            await addExercise(ex);
            setCustom(false);
          }}
        >
          <Field label="Name">
            <input
              className="input"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Primary muscle">
              <select
                className="input"
                value={draft.muscle}
                onChange={(e) => setDraft({ ...draft, muscle: e.target.value as typeof draft.muscle })}
              >
                {MUSCLES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Equipment">
              <select
                className="input"
                value={draft.equipment}
                onChange={(e) => setDraft({ ...draft, equipment: e.target.value as typeof draft.equipment })}
              >
                {EQUIPMENT.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.compound}
              onChange={(e) => setDraft({ ...draft, compound: e.target.checked })}
              className="h-5 w-5"
            />{' '}
            Compound lift (5 lb steps, warm-up ramp)
          </label>
          <button className="btn-primary w-full" type="submit">
            Create & add
          </button>
        </form>
      </Sheet>
    </div>
  );
}

function fmtWeekday(w: number) {
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][w - 1];
}
