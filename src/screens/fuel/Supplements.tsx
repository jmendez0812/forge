import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { Heatmap } from '@/components/signature';
import {
  Banner,
  Card,
  Field,
  PageHeader,
  PageSkeleton,
  Ring,
  SectionHeader,
  Sheet,
  cx,
} from '@/components/ui';
import { toggleSupplement } from '@/db/actions';
import { db } from '@/db/db';
import type { SupplementDef, SupplementTiming } from '@/db/types';
import { lastNDays, parseHHMM, fmtMinutes } from '@/engine/dates';
import { useClock, useCore } from '@/hooks/useForge';
import { programDayFor, suppsDueCount } from '@/lib/derive';
import { haptic } from '@/lib/fx';

const GROUPS: { t: SupplementTiming; label: string; when: (w: number) => string }[] = [
  { t: 'am', label: 'Morning · with breakfast', when: () => '07:30' },
  { t: 'pre', label: 'Pre-workout', when: (w) => `${fmtMinutes(w - 45)} (30–45 min before)` },
  { t: 'post', label: 'Post-workout', when: () => 'after training / in shake' },
  { t: 'pm', label: 'Afternoon', when: () => '' },
  { t: 'night', label: 'Night', when: () => '21:30 wind-down' },
  { t: 'anytime', label: 'All day', when: () => 'in water' },
];

export default function Supplements() {
  const core = useCore();
  const { today } = useClock();
  const [edit, setEdit] = useState<SupplementDef | null>(null);
  if (!core) return <PageSkeleton />;
  const taken = new Set(core.suppLogs.filter((l) => l.date === today).map((l) => l.supplementId));
  const training = programDayFor(core, today)?.focus !== 'rest';
  const active = core.suppDefs.filter((s) => s.active);
  const due = suppsDueCount(core.suppDefs, training);
  const doneN = active.filter(
    (s) => taken.has(s.id) && (training || (s.timing !== 'pre' && s.timing !== 'post')),
  ).length;
  const days = lastNDays(today, 91);
  const heat = new Map(
    days
      .map((d) => {
        const pd = programDayFor(core, d);
        const n = suppsDueCount(core.suppDefs, pd?.focus !== 'rest');
        const t = new Set(core.suppLogs.filter((l) => l.date === d).map((l) => l.supplementId)).size;
        return [d, n ? Math.min(1, t / n) : 0] as const;
      })
      .filter(([, v]) => v > 0),
  );
  const last30 = lastNDays(today, 30);
  const comp30 = last30.reduce((a, d) => a + (heat.get(d) ?? 0), 0) / 30;
  const w = parseHHMM(core.settings.workoutTime);

  return (
    <div>
      <PageHeader
        title="Supplements"
        sub="Timed stack · tap to check off"
        right={
          <button
            className="btn-ghost text-xs"
            onClick={() =>
              setEdit({ id: '', name: '', dose: '', timing: 'am', notes: '', order: 99, active: true })
            }
          >
            <Icon name="plus" size={16} /> Add
          </button>
        }
      />
      <Card className="flex items-center gap-5">
        <Ring
          value={due ? doneN / due : 0}
          size={92}
          stroke={9}
          color="url(#ring-recover)"
          label="Today's supplement compliance"
        >
          <span className="num text-lg font-bold">
            {doneN}/{due}
          </span>
        </Ring>
        <div>
          <div className="label">30-day compliance</div>
          <div className="num text-3xl font-bold">{Math.round(comp30 * 100)}%</div>
          <div className="text-xs text-mute">
            {training ? 'Training day — pre/post included' : 'Rest day — pre/post skipped'}
          </div>
        </div>
      </Card>

      {GROUPS.map((g) => {
        const items = core.suppDefs.filter((s) => s.timing === g.t);
        if (!items.length) return null;
        return (
          <div key={g.t}>
            <SectionHeader title={g.label} sub={g.when(w)} />
            <div className="space-y-2">
              {items.map((s) => (
                <Card key={s.id} className={cx('flex items-center gap-3 !p-3', !s.active && 'opacity-40')}>
                  <button
                    className={cx(
                      'grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition active:scale-90',
                      taken.has(s.id) ? 'border-ok/40 bg-ok/20 text-ok' : 'border-line bg-white/5 text-faint',
                    )}
                    onClick={() => {
                      haptic(10);
                      void toggleSupplement(today, s.id);
                    }}
                    aria-pressed={taken.has(s.id)}
                    aria-label={`${s.name} taken`}
                    disabled={!s.active}
                  >
                    <Icon name="check" />
                  </button>
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(s)}>
                    <div className="text-sm font-semibold">
                      {s.name} <span className="font-normal text-mute">· {s.dose}</span>
                    </div>
                    <div className="text-xs text-faint">{s.notes}</div>
                  </button>
                </Card>
              ))}
            </div>
          </div>
        );
      })}

      <SectionHeader title="Compliance heatmap" sub="Last 13 weeks" />
      <Card>
        <Heatmap values={heat} end={today} color="0,212,255" label="Supplement compliance heatmap" />
      </Card>

      <SectionHeader title="Stack notes" />
      <div className="space-y-2">
        <Banner
          tone="info"
          icon="flask"
          title="Creatine & lab creatinine"
          body="Creatine can raise serum creatinine on labs — it is not kidney damage; tell your doctor you take it."
        />
        <Banner
          tone="info"
          icon="info"
          title="Vitamin D dose reduced"
          body="Nov 2025: 25-OH D 59.8 ng/mL (30–100). Staying at 2,000–3,000 IU keeps you in range."
        />
        <Banner
          tone="info"
          icon="info"
          title="Fish oil"
          body="Count EPA + DHA (3–4 g), not total oil. Take with food to limit reflux."
        />
      </div>

      <Sheet
        open={edit !== null}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'Edit supplement' : 'Add supplement'}
      >
        {edit && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              await db.supplementDefs.put({ ...edit, id: edit.id || `supp-${Date.now()}` });
              setEdit(null);
            }}
          >
            <Field label="Name">
              <input
                className="input"
                required
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="Dose">
              <input
                className="input"
                value={edit.dose}
                onChange={(e) => setEdit({ ...edit, dose: e.target.value })}
              />
            </Field>
            <Field label="Timing">
              <select
                className="input"
                value={edit.timing}
                onChange={(e) => setEdit({ ...edit, timing: e.target.value as SupplementTiming })}
              >
                {GROUPS.map((g) => (
                  <option key={g.t} value={g.t}>
                    {g.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Notes">
              <textarea
                className="input min-h-[70px] py-2"
                value={edit.notes}
                onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={edit.active}
                onChange={(e) => setEdit({ ...edit, active: e.target.checked })}
              />{' '}
              Active
            </label>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" type="submit">
                Save
              </button>
              {edit.id && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={async () => {
                    await db.supplementDefs.delete(edit.id);
                    setEdit(null);
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              )}
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}
