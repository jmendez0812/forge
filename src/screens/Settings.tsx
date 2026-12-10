import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { NotifyPermissionButton } from '@/components/system';
import {
  Card,
  Field,
  NumberInput,
  PageHeader,
  PageSkeleton,
  SectionHeader,
  Sheet,
  Toggle,
} from '@/components/ui';
import { setKV, setSetting } from '@/db/actions';
import { downloadJson, exportAll, importAll, parseBackup, type Backup, type ImportDiff } from '@/db/backup';
import { db, TABLES } from '@/db/db';
import { loadSampleHistory } from '@/db/demo';
import { resetAll } from '@/db/seed';
import type { Reminders } from '@/db/settings';
import { EQUIPMENT, type Profile } from '@/db/types';
import { diffDays, fmtKey } from '@/engine/dates';
import { useClock, useKV, useSettings } from '@/hooks/useForge';
import { useInstallPrompt } from '@/lib/pwa';
import { useCloud } from '@/sync/cloud';
import { CloudSyncSection } from '@/components/CloudSync';
import { useUI } from '@/store/ui';

function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id}>
      <SectionHeader title={title} />
      <Card className="space-y-3">{children}</Card>
    </section>
  );
}

function fmtBytes(n: number) {
  return n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`;
}

export default function Settings() {
  const settings = useSettings();
  const profile = useLiveQuery(() => db.profile.get('me'));
  const { today } = useClock();
  const toast = useUI((s) => s.toast);
  const install = useInstallPrompt();
  const [p, setP] = useState<Profile | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [rows, setRows] = useState<number | null>(null);
  const [pending, setPending] = useState<{ backup: Backup; diff: ImportDiff[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const cloudEmail = useCloud((s) => s.email);
  const lastBackup = useKV<string | null>('lastBackupAt', null);

  useEffect(() => {
    if (profile && !p) setP(profile);
  }, [profile, p]);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 }));
    void navigator.storage?.persisted?.().then(setPersisted);
    void Promise.all(TABLES.map((t) => db.table(t).count())).then((c) =>
      setRows(c.reduce((a, b) => a + b, 0)),
    );
  }, [pending, busy]);

  if (!settings || !p) return <PageSkeleton />;
  const saveProfile = async (np: Profile) => {
    setP(np);
    await db.profile.put(np);
  };
  const r = settings.reminders;
  const setRem = (patch: Partial<Reminders>) => setSetting('reminders', { ...r, ...patch });

  return (
    <div className="pb-8">
      <PageHeader title="Settings" sub="Everything is stored only on this device" />

      <Section title="Profile">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Name">
            <input
              className="input"
              value={p.name}
              onChange={(e) => saveProfile({ ...p, name: e.target.value })}
            />
          </Field>
          <Field label="Date of birth">
            <input
              type="date"
              className="input"
              value={p.dob}
              onChange={(e) => saveProfile({ ...p, dob: e.target.value })}
            />
          </Field>
          <Field label="Height (in)">
            <NumberInput
              value={p.heightIn}
              step={0.5}
              onChange={(v) => v && saveProfile({ ...p, heightIn: v })}
            />
          </Field>
          <Field label="Units">
            <select
              className="input"
              value={p.units}
              onChange={(e) => saveProfile({ ...p, units: e.target.value as Profile['units'] })}
            >
              <option value="lb">lb</option>
              <option value="kg">kg</option>
            </select>
          </Field>
          <Field label="Timezone">
            <input
              className="input"
              value={p.tz}
              onChange={(e) => saveProfile({ ...p, tz: e.target.value })}
            />
          </Field>
          <Field label="Program start">
            <input
              type="date"
              className="input"
              value={p.startDate}
              onChange={(e) => saveProfile({ ...p, startDate: e.target.value })}
            />
          </Field>
        </div>
      </Section>

      <Section title="Goals">
        <div className="grid grid-cols-3 gap-2">
          <Field label="Happy (lb)">
            <NumberInput
              value={p.goalWeights.happy}
              onChange={(v) => v && saveProfile({ ...p, goalWeights: { ...p.goalWeights, happy: v } })}
            />
          </Field>
          <Field label="Goal (lb)">
            <NumberInput
              value={p.goalWeights.final}
              onChange={(v) => v && saveProfile({ ...p, goalWeights: { ...p.goalWeights, final: v } })}
            />
          </Field>
          <Field label="Stretch (lb)">
            <NumberInput
              value={p.goalWeights.stretch}
              onChange={(v) => v && saveProfile({ ...p, goalWeights: { ...p.goalWeights, stretch: v } })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Nice-to-have date">
            <input
              type="date"
              className="input"
              value={p.niceToHaveDate}
              onChange={(e) => saveProfile({ ...p, niceToHaveDate: e.target.value })}
            />
          </Field>
          <Field label="Start weight (lb)">
            <NumberInput
              value={settings.startWeightLb}
              onChange={(v) => v && setSetting('startWeightLb', v)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(['bench', 'squat', 'deadlift'] as const).map((k) => (
            <Field key={k} label={`${k} start`}>
              <NumberInput
                value={settings.startLifts[k]}
                step={5}
                onChange={(v) => v && setSetting('startLifts', { ...settings.startLifts, [k]: v })}
              />
            </Field>
          ))}
        </div>
        <Field label="Cut trigger (trend lb)" hint="Block 3 suggests starting the cut at this trend weight">
          <NumberInput
            value={settings.cutThresholdLb}
            onChange={(v) => v && setSetting('cutThresholdLb', v)}
          />
        </Field>
      </Section>

      <Section title="Nutrition & training">
        <div className="grid grid-cols-2 gap-2">
          <Field label="kcal override" hint="Blank = use phase target">
            <NumberInput
              value={settings.kcalOverride}
              step={50}
              onChange={(v) => setSetting('kcalOverride', v)}
            />
          </Field>
          <Field label="Protein override (g)">
            <NumberInput
              value={settings.proteinOverride}
              step={5}
              onChange={(v) => setSetting('proteinOverride', v)}
            />
          </Field>
          <Field label="Water target (oz)">
            <NumberInput
              value={settings.hydrationTargetOz}
              step={4}
              onChange={(v) => v && setSetting('hydrationTargetOz', v)}
            />
          </Field>
          <Field label="Usual workout time">
            <input
              type="time"
              className="input"
              value={settings.workoutTime}
              onChange={(e) => setSetting('workoutTime', e.target.value)}
            />
          </Field>
        </div>
        <Link to="/plan" className="btn-ghost w-full">
          <Icon name="calendar" size={18} /> Phase editor
        </Link>
        <div>
          <div className="label mb-2">Equipment available (filters swaps)</div>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT.map((e) => {
              const on = settings.equipment.includes(e);
              return (
                <button
                  key={e}
                  aria-pressed={on}
                  onClick={() =>
                    setSetting(
                      'equipment',
                      on ? settings.equipment.filter((x) => x !== e) : [...settings.equipment, e],
                    )
                  }
                  className={`chip !py-2 ${on ? '!border-accent2 !bg-accent2/20 !text-ink' : ''}`}
                >
                  {on && <Icon name="check" size={12} />} {e}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      <Section title="Reminders">
        <Toggle
          checked={r.enabled}
          onChange={(v) => setRem({ enabled: v })}
          label="Reminders on"
          sub="Fire while FORGE is open; notifications when permitted, otherwise in-app banners"
        />
        <NotifyPermissionButton />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(
            [
              ['weighIn', 'Weigh-in + AM stack'],
              ['shake', 'Shake'],
              ['shakeEscalate', 'Shake escalation'],
              ['mealLog', 'Log meals'],
              ['windDown', 'Magnesium + wind-down'],
              ['reviewTime', 'Sunday review'],
            ] as const
          ).map(([k, label]) => (
            <Field key={k} label={label}>
              <input
                type="time"
                className="input"
                value={r[k]}
                onChange={(e) => setRem({ [k]: e.target.value })}
              />
            </Field>
          ))}
          <Field label="Quiet from">
            <input
              type="time"
              className="input"
              value={r.quietStart}
              onChange={(e) => setRem({ quietStart: e.target.value })}
            />
          </Field>
          <Field label="Quiet until">
            <input
              type="time"
              className="input"
              value={r.quietEnd}
              onChange={(e) => setRem({ quietEnd: e.target.value })}
            />
          </Field>
          <Field label="Photo day">
            <select
              className="input"
              value={r.photoDay}
              onChange={(e) => setRem({ photoDay: Number(e.target.value) })}
            >
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p className="text-xs text-faint">
          Pre-workout (citrulline) fires 45 min before your usual workout time. Lab reminder date lives in
          Health & Labs.
        </p>
      </Section>

      <Section title="Look & feel">
        <Toggle
          checked={settings.glow}
          onChange={(v) => setSetting('glow', v)}
          label="Neon glow"
          sub="Ambient glows and ring halos"
        />
        <Toggle
          checked={settings.reduceMotion}
          onChange={(v) => setSetting('reduceMotion', v)}
          label="Reduce motion"
          sub="Also respects your OS setting"
        />
        <Toggle
          checked={settings.sound}
          onChange={(v) => setSetting('sound', v)}
          label="Sounds"
          sub="PR chime, rest-timer beep"
        />
        <Toggle
          checked={settings.haptics}
          onChange={(v) => setSetting('haptics', v)}
          label="Haptics"
          sub="Vibration where supported"
        />
      </Section>

      <Section title="Modules">
        <Toggle
          checked={settings.endurance}
          onChange={(v) => setSetting('endurance', v)}
          label="Endurance module"
          sub="Run log, weekly mileage, half → full marathon base plan"
        />
        {install.canInstall && (
          <button className="btn-primary w-full" onClick={install.install}>
            <Icon name="install" size={18} /> Install FORGE
          </button>
        )}
        {!install.canInstall && (
          <p className="text-xs text-faint">
            {install.standalone
              ? 'Installed ✓'
              : 'To install: browser menu → “Install app” / iOS Share → “Add to Home Screen”.'}
          </p>
        )}
      </Section>

      <Section title="Cloud sync" id="cloud">
        <CloudSyncSection />
      </Section>

      <Section title="Data" id="backup">
        <div className="flex items-center justify-between text-sm">
          <span className="text-mute">Stored on this device</span>
          <span className="num">
            {rows !== null ? `${rows.toLocaleString()} rows` : '…'}
            {usage ? ` · ${fmtBytes(usage.used)}` : ''}
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-mute">Protected from browser cleanup</span>
          <span className={persisted ? 'text-ok' : 'text-warn'}>
            {persisted === null ? '…' : persisted ? 'Yes' : 'Not yet — install the app'}
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-mute">Last backup</span>
          <span className={lastBackup && diffDays(lastBackup, today) <= 14 ? 'num' : 'num text-warn'}>
            {lastBackup ? `${fmtKey(lastBackup, 'MMM d')} (${diffDays(lastBackup, today)}d ago)` : 'Never'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                downloadJson(await exportAll(db), `forge-backup-${today}.json`);
                await setKV('lastBackupAt', today);
                toast({
                  tone: 'good',
                  title: 'Backup exported',
                  body: 'Includes photos. Keep it somewhere safe.',
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="download" size={18} /> Export
          </button>
          <label className="btn-ghost cursor-pointer">
            <Icon name="upload" size={18} /> Import
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const res = await parseBackup(db, JSON.parse(await f.text()));
                  if (!res.ok) toast({ tone: 'bad', title: 'Import failed', body: res.error });
                  else setPending({ backup: res.backup, diff: res.diff });
                } catch {
                  toast({ tone: 'bad', title: 'Import failed', body: 'That file isn’t valid JSON.' });
                }
              }}
            />
          </label>
        </div>
        <button
          className="btn-ghost w-full"
          disabled={busy}
          onClick={async () => {
            if (
              !confirm(
                'Add ~6 weeks of sample history (weights, workouts, meals) before today? Good for exploring charts.' +
                  (cloudEmail ? ' Cloud sync is on, so it will be uploaded too.' : ''),
              )
            )
              return;
            setBusy(true);
            await loadSampleHistory(today);
            setBusy(false);
            toast({ tone: 'good', title: 'Sample history loaded' });
          }}
        >
          <Icon name="sparkle" size={18} /> Load sample history (demo)
        </button>
        <button
          className="btn-ghost w-full !text-bad"
          onClick={async () => {
            if (
              !confirm(
                'Reset ALL data to the starting seed? Logs and photos will be erased. Export first if unsure.' +
                  (cloudEmail ? ' Cloud sync is on, so your cloud copy will be reset too.' : ''),
              )
            )
              return;
            await resetAll(db);
            toast({ tone: 'info', title: 'Reset to demo seed' });
            location.reload();
          }}
        >
          <Icon name="trash" size={18} /> Reset demo data
        </button>
      </Section>

      <p className="mt-6 text-center text-[11px] text-faint">
        FORGE v1.1 · offline-first · optional private cloud sync · no tracking
      </p>

      <Sheet open={pending !== null} onClose={() => setPending(null)} title="Restore backup?">
        {pending && (
          <div className="space-y-3">
            <p className="text-sm text-mute">
              This replaces everything on this device with the backup from{' '}
              {new Date(pending.backup.exportedAt).toLocaleString()}.
              {cloudEmail && ' Cloud sync is on, so your cloud copy will match it too.'}
            </p>
            <div className="max-h-64 overflow-y-auto rounded-2xl border border-line">
              <table className="num w-full text-xs">
                <thead>
                  <tr className="text-left text-faint">
                    <th className="px-3 py-1.5">Table</th>
                    <th className="px-3 py-1.5 text-right">Now</th>
                    <th className="px-3 py-1.5 text-right">Backup</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.diff.map((d) => (
                    <tr key={d.table} className="border-t border-line">
                      <td className="px-3 py-1.5 font-sans">{d.table}</td>
                      <td className="px-3 py-1.5 text-right text-mute">{d.current}</td>
                      <td className={`px-3 py-1.5 text-right ${d.incoming !== d.current ? 'text-cyan' : ''}`}>
                        {d.incoming}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="btn-primary w-full"
              onClick={async () => {
                await importAll(db, pending.backup);
                setPending(null);
                toast({ tone: 'good', title: 'Backup restored' });
              }}
            >
              Replace & restore
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
