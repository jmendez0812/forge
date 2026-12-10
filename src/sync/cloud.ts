import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { liveQuery } from 'dexie';
import { create } from 'zustand';
import { db } from '@/db/db';
import { resetSyncState, syncOnce, type Remote, type RemoteRow } from './engine';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloudConfigured = !!(SUPABASE_URL && SUPABASE_KEY);

const TABLE = 'forge_records';
const BUCKET = 'forge-photos';
const PAGE = 1000;

export type CloudStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

interface CloudState {
  status: CloudStatus;
  email: string | null;
  lastSyncedAt: number | null;
  error: string | null;
  /** Local changes waiting to upload. */
  pending: number;
}

export const useCloud = create<CloudState>(() => ({
  status: 'off',
  email: null,
  lastSyncedAt: null,
  error: null,
  pending: 0,
}));

let clientPromise: Promise<SupabaseClient> | null = null;
/** Loaded on demand so local-only use never downloads the Supabase SDK. */
function client(): Promise<SupabaseClient> {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL!, SUPABASE_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'forge-auth',
      },
    }),
  );
  return clientPromise;
}

const message = (e: unknown) =>
  e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e);

function supabaseRemote(sb: SupabaseClient, uid: string): Remote {
  const path = (id: string) => `${uid}/${id}`;
  return {
    async push(rows) {
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200).map((r) => ({ ...r, user_id: uid }));
        const { error } = await sb.from(TABLE).upsert(chunk, { onConflict: 'user_id,tbl,id' });
        if (error) throw error;
      }
    },
    async pull(since) {
      const out: RemoteRow[] = [];
      for (let from = 0; ; from += PAGE) {
        let q = sb.from(TABLE).select('tbl,id,data,deleted,updated_at').eq('user_id', uid);
        if (since) q = q.gt('updated_at', since);
        const { data, error } = await q.order('updated_at', { ascending: true }).range(from, from + PAGE - 1);
        if (error) throw error;
        out.push(...(data as RemoteRow[]));
        if (data.length < PAGE) return out;
      }
    },
    async putPhoto(id, blob) {
      const { error } = await sb.storage
        .from(BUCKET)
        .upload(path(id), blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
      if (error) throw error;
    },
    async getPhoto(id) {
      const { data, error } = await sb.storage.from(BUCKET).download(path(id));
      if (error || !data) throw error ?? new Error('Photo download failed');
      return data;
    },
    async deletePhoto(id) {
      await sb.storage.from(BUCKET).remove([path(id)]);
    },
  };
}

let session: Session | null = null;
let running: Promise<void> | null = null;
let rerun = false;

/** Single-flight sync; a request made mid-sync triggers one more round afterwards. */
export function syncNow(): Promise<void> {
  if (!session) return Promise.resolve();
  if (running) {
    rerun = true;
    return running;
  }
  running = (async () => {
    do {
      rerun = false;
      const s = session;
      if (!s) break;
      if (!navigator.onLine) {
        useCloud.setState({ status: 'offline' });
        break;
      }
      useCloud.setState({ status: 'syncing', error: null });
      try {
        await syncOnce(db, supabaseRemote(await client(), s.user.id));
        useCloud.setState({ status: 'idle', lastSyncedAt: Date.now() });
      } catch (e) {
        useCloud.setState({ status: 'error', error: message(e) });
        break;
      }
    } while (rerun);
  })().finally(() => {
    running = null;
  });
  return running;
}

let started = false;

/** Restores the saved session and keeps data syncing: on sign-in, focus, reconnect, local edits, every minute. */
export async function startCloudSync(): Promise<void> {
  if (!cloudConfigured || started) return;
  started = true;
  const sb = await client();
  const apply = (s: Session | null) => {
    const before = session?.user.id;
    session = s;
    useCloud.setState({
      email: s?.user.email ?? null,
      status: s ? (navigator.onLine ? 'idle' : 'offline') : 'off',
      error: null,
    });
    // Defer: Supabase must not be called from inside its own auth callback.
    if (s && s.user.id !== before) setTimeout(() => void syncNow(), 0);
  };
  apply((await sb.auth.getSession()).data.session);
  sb.auth.onAuthStateChange((_event, s) => apply(s));

  addEventListener('online', () => void syncNow());
  addEventListener('offline', () => session && useCloud.setState({ status: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, 60_000);

  let debounce: number | undefined;
  liveQuery(() => db.outbox.count()).subscribe((pending) => {
    useCloud.setState({ pending });
    if (pending > 0 && session) {
      clearTimeout(debounce);
      debounce = window.setTimeout(() => void syncNow(), 2500);
    }
  });
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await (await client()).auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Returns whether the account is ready now or waits for the confirmation email. */
export async function signUp(email: string, password: string): Promise<'signed-in' | 'confirm-email'> {
  const { data, error } = await (
    await client()
  ).auth.signUp({
    email,
    password,
    options: { emailRedirectTo: location.origin },
  });
  if (error) throw error;
  return data.session ? 'signed-in' : 'confirm-email';
}

/** Signs out; data on this device stays. The next sign-in starts with a cloud-wins first sync. */
export async function signOut(): Promise<void> {
  await (await client()).auth.signOut();
  await resetSyncState(db);
  useCloud.setState({ status: 'off', email: null, lastSyncedAt: null, error: null });
}
