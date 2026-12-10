import { useState } from 'react';
import { cloudConfigured, signIn, signOut, signUp, syncNow, useCloud, type CloudStatus } from '@/sync/cloud';
import { useUI } from '@/store/ui';
import { Icon } from './Icon';
import { Banner, Field, cx } from './ui';

function ago(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

const DOT: Record<CloudStatus, string> = {
  off: 'bg-faint',
  idle: 'bg-ok',
  syncing: 'bg-cyan animate-pulse',
  offline: 'bg-warn',
  error: 'bg-bad',
};

export function CloudSyncSection() {
  const { status, email, lastSyncedAt, error, pending } = useCloud();
  const toast = useUI((s) => s.toast);
  const [mail, setMail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!cloudConfigured) {
    return (
      <Banner
        tone="info"
        icon="info"
        title="Cloud sync isn't set up in this build"
        body="Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local and rebuild — see README → Cloud sync."
      />
    );
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast({ tone: 'bad', title: 'Cloud sync', body: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (!email) {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await signIn(mail.trim(), password);
            setPassword('');
            toast({ tone: 'good', title: 'Signed in', body: 'Syncing your history…' });
          });
        }}
      >
        <p className="text-sm text-mute">
          Keep a private copy of everything in the cloud and use FORGE on more than one device. Your data also
          stays on this device, and the app keeps working offline.
        </p>
        <Field label="Email">
          <input
            className="input"
            type="email"
            autoComplete="email"
            required
            value={mail}
            onChange={(e) => setMail(e.target.value)}
          />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary" type="submit" disabled={busy}>
            Sign in
          </button>
          <button
            className="btn-ghost"
            type="button"
            disabled={busy || !mail.includes('@') || password.length < 8}
            onClick={() =>
              void run(async () => {
                const res = await signUp(mail.trim(), password);
                setPassword('');
                toast(
                  res === 'signed-in'
                    ? { tone: 'good', title: 'Account created', body: 'Uploading your history…' }
                    : {
                        tone: 'info',
                        title: 'Check your email',
                        body: 'Confirm your address, then sign in here.',
                      },
                );
              })
            }
          >
            Create account
          </button>
        </div>
      </form>
    );
  }

  const line =
    status === 'syncing'
      ? 'Syncing…'
      : status === 'offline'
        ? 'Offline — changes are saved here and sync when you’re back online'
        : status === 'error'
          ? `Sync problem: ${error ?? 'unknown error'}`
          : lastSyncedAt
            ? `Synced ${ago(lastSyncedAt)}`
            : 'Connected';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-mute">Signed in as</span>
        <span className="truncate font-medium">{email}</span>
      </div>
      <div className="flex items-start gap-2 text-sm" role="status" aria-live="polite">
        <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', DOT[status])} />
        <span className={status === 'error' ? 'text-bad' : ''}>{line}</span>
      </div>
      {pending > 0 && status !== 'syncing' && (
        <p className="text-xs text-mute">
          {pending.toLocaleString()} change{pending === 1 ? '' : 's'} waiting to upload
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          className="btn-primary"
          disabled={busy || status === 'syncing'}
          onClick={() => void run(syncNow)}
        >
          <Icon name="refresh" size={18} /> Sync now
        </button>
        <button
          className="btn-ghost"
          disabled={busy}
          onClick={() => {
            if (!confirm('Sign out of cloud sync? Your data stays on this device.')) return;
            void run(async () => {
              await signOut();
              toast({ tone: 'info', title: 'Signed out', body: 'Data on this device is unchanged.' });
            });
          }}
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
