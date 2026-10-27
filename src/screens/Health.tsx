import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axis, dateTick, grid, tooltipStyle } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { Banner, Card, Field, NumberInput, PageHeader, SectionHeader, Sheet, cx } from '@/components/ui';
import { addLab, addNote, setSetting } from '@/db/actions';
import { db } from '@/db/db';
import type { LabResult } from '@/db/types';
import { diffDays, fmtKey } from '@/engine/dates';
import { labFlag } from '@/engine/body';
import { useClock, useSettings } from '@/hooks/useForge';

export default function Health() {
  const nav = useNavigate();
  const { today } = useClock();
  const settings = useSettings();
  const labs = useLiveQuery(() => db.labs.toArray());
  const notes = useLiveQuery(() => db.notes.where('tags').equals('physician').toArray());
  const [marker, setMarker] = useState('Triglycerides');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Omit<LabResult, 'id' | 'flag'>>({
    date: today,
    panel: 'Lipids',
    marker: 'Triglycerides',
    value: 0,
    unit: 'mg/dL',
    refLow: 0,
    refHigh: 149,
    fasting: true,
  });
  const [noteText, setNoteText] = useState('');

  const latestDate = useMemo(() => (labs ?? []).reduce((a, l) => (l.date > a ? l.date : a), ''), [labs]);
  const latest = (labs ?? []).filter((l) => l.date === latestDate);
  const panels = [...new Set(latest.map((l) => l.panel))];
  const markers = [...new Set((labs ?? []).map((l) => l.marker))].sort();
  const series = (labs ?? []).filter((l) => l.marker === marker).sort((a, b) => (a.date < b.date ? -1 : 1));
  const ref = series[series.length - 1];
  const due = settings?.labReminderDate;
  const daysToDue = due ? diffDays(today, due) : null;

  return (
    <div>
      <PageHeader
        title="Health & Labs"
        sub="Values, ranges and dates only — no identifiers stored"
        back={() => nav(-1)}
        right={
          <button className="btn-ghost text-xs" onClick={() => setAdding(true)}>
            <Icon name="plus" size={16} /> Result
          </button>
        }
      />

      <div className="space-y-2">
        {due && (
          <Banner
            tone={daysToDue !== null && daysToDue <= 0 ? 'warn' : 'info'}
            icon="calendar"
            title={`Fasted lipid panel ${daysToDue !== null && daysToDue <= 0 ? 'due now' : `due ${fmtKey(due, 'MMM d, yyyy')}`}`}
            body="10–12 h fast, water only. Repeat because the Nov 2025 draw was non-fasting."
            action={
              <input
                type="date"
                className="input !min-h-[36px] w-36 text-xs"
                value={due}
                onChange={(e) => setSetting('labReminderDate', e.target.value)}
                aria-label="Lab reminder date"
              />
            }
          />
        )}
        <Banner
          tone="info"
          icon="info"
          title="Other follow-ups (only if you and your physician decide)"
          body="Fasting insulin, IGF-1 and testosterone baselines — only if you’re exploring hormonal topics with a physician."
        />
      </div>

      {latest.length > 0 && (
        <>
          <SectionHeader
            title={`Results · ${fmtKey(latestDate, 'MMM d, yyyy')}`}
            sub={latest.some((l) => !l.fasting) ? 'NON-FASTING draw' : 'Fasting draw'}
          />
          {latest.some((l) => !l.fasting) && (
            <div className="mb-2">
              <Banner
                tone="warn"
                icon="warning"
                title="Non-fasting sample"
                body="Triglycerides and calculated LDL read high after eating. Interpret lipids with caution until the fasted repeat."
              />
            </div>
          )}
          <div className="space-y-3">
            {panels.map((p) => (
              <Card key={p} className="!p-0 overflow-hidden">
                <div className="border-b border-line px-4 py-2.5 font-display font-semibold">{p}</div>
                <table className="w-full text-sm">
                  <tbody>
                    {latest
                      .filter((l) => l.panel === p)
                      .map((l) => (
                        <tr key={l.id} className="border-b border-line/50 last:border-0">
                          <td className="px-4 py-2">
                            <button className="text-left hover:text-cyan" onClick={() => setMarker(l.marker)}>
                              {l.marker}
                            </button>
                            {l.annotation && <div className="text-[11px] text-warn">{l.annotation}</div>}
                          </td>
                          <td
                            className={cx(
                              'num px-2 py-2 text-right font-semibold',
                              l.flag === 'H' && 'text-bad',
                              l.flag === 'L' && 'text-warn',
                            )}
                          >
                            {l.value}{' '}
                            {l.flag && (
                              <span className="ml-1 rounded bg-bad/20 px-1 text-[10px]">{l.flag}</span>
                            )}
                          </td>
                          <td className="num px-4 py-2 text-right text-xs text-faint">
                            {l.refLow !== null && l.refHigh !== null
                              ? `${l.refLow}–${l.refHigh}`
                              : l.refLow !== null
                                ? `>${l.refLow}`
                                : l.refHigh !== null
                                  ? `<${l.refHigh}`
                                  : ''}{' '}
                            {l.unit}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </Card>
            ))}
          </div>
        </>
      )}

      <SectionHeader title="Marker trend" />
      <Card className="!p-3">
        <select
          className="input mb-2"
          value={marker}
          onChange={(e) => setMarker(e.target.value)}
          aria-label="Marker"
        >
          {markers.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <div className="h-48">
          <ResponsiveContainer>
            <LineChart data={series} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
              <CartesianGrid {...grid} />
              <XAxis dataKey="date" tickFormatter={dateTick} {...axis} />
              <YAxis {...axis} domain={['auto', 'auto']} />
              <Tooltip {...tooltipStyle} />
              {ref && ref.refLow !== null && ref.refHigh !== null && (
                <ReferenceArea y1={ref.refLow} y2={ref.refHigh} fill="rgba(57,199,122,.08)" />
              )}
              <Line dataKey="value" name={marker} stroke="#e94560" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {series.length < 2 && (
          <p className="text-center text-xs text-faint">Add a second result to see a trend.</p>
        )}
      </Card>

      <SectionHeader title="Discuss with your physician" />
      <Card className="space-y-1.5">
        {(notes ?? []).map((n) => (
          <label
            key={n.id}
            className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl p-2 hover:bg-white/5"
          >
            <input
              type="checkbox"
              checked={!!n.done}
              onChange={() => db.notes.update(n.id, { done: !n.done })}
              className="mt-1 h-5 w-5 shrink-0"
            />
            <span className={cx('flex-1 text-sm', n.done && 'text-faint line-through')}>{n.text}</span>
            <button
              className="text-faint hover:text-bad"
              aria-label="Delete item"
              onClick={(e) => {
                e.preventDefault();
                void db.notes.delete(n.id);
              }}
            >
              <Icon name="x" size={14} />
            </button>
          </label>
        ))}
        <form
          className="flex gap-2 pt-1"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!noteText.trim()) return;
            await addNote({ date: today, text: noteText.trim(), tags: ['physician'], done: false });
            setNoteText('');
          }}
        >
          <input
            className="input"
            placeholder="Add a question or symptom…"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            aria-label="New physician note"
          />
          <button className="btn-primary w-12 p-0" aria-label="Add">
            <Icon name="plus" />
          </button>
        </form>
      </Card>

      <SectionHeader title="Safety" />
      <div className="space-y-2">
        <Banner
          tone="info"
          icon="shield"
          title="Investigational compounds"
          body="Investigational compounds are not FDA-approved for these uses; baseline labs and a physician are required before considering anything."
        />
        <Banner tone="bad" icon="warning" title="Fever > 101 °F or vomiting → skip training today" />
        <Banner tone="bad" icon="warning" title="Unexplained abdominal pain → contact a clinician" />
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add lab result">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            await addLab({ ...draft, flag: labFlag(draft.value, draft.refLow, draft.refHigh) });
            setAdding(false);
            setMarker(draft.marker);
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Date">
              <input
                type="date"
                className="input"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </Field>
            <Field label="Panel">
              <input
                className="input"
                value={draft.panel}
                onChange={(e) => setDraft({ ...draft, panel: e.target.value })}
              />
            </Field>
            <Field label="Marker">
              <input
                className="input"
                list="markers"
                value={draft.marker}
                onChange={(e) => {
                  const prev = (labs ?? []).find((l) => l.marker === e.target.value);
                  setDraft({
                    ...draft,
                    marker: e.target.value,
                    ...(prev
                      ? { unit: prev.unit, refLow: prev.refLow, refHigh: prev.refHigh, panel: prev.panel }
                      : {}),
                  });
                }}
              />
            </Field>
            <datalist id="markers">
              {markers.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <Field label="Value">
              <NumberInput
                value={draft.value}
                onChange={(v) => setDraft({ ...draft, value: v ?? 0 })}
                step={0.01}
              />
            </Field>
            <Field label="Unit">
              <input
                className="input"
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
              />
            </Field>
            <Field label="Fasting?">
              <select
                className="input"
                value={draft.fasting ? 'y' : 'n'}
                onChange={(e) => setDraft({ ...draft, fasting: e.target.value === 'y' })}
              >
                <option value="y">Fasting</option>
                <option value="n">Non-fasting</option>
              </select>
            </Field>
            <Field label="Ref low">
              <NumberInput value={draft.refLow} onChange={(v) => setDraft({ ...draft, refLow: v })} />
            </Field>
            <Field label="Ref high">
              <NumberInput value={draft.refHigh} onChange={(v) => setDraft({ ...draft, refHigh: v })} />
            </Field>
          </div>
          <p className="text-xs text-faint">
            Don’t enter names, phone numbers, or accession IDs — values only.
          </p>
          <button className="btn-primary w-full" type="submit">
            Save result
          </button>
        </form>
      </Sheet>
    </div>
  );
}
