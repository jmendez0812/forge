import { TABLES, type ForgeDB } from '@/db/db';
import { OUTBOX, outboxKey, queueAll } from '@/db/outbox';
import type { Photo } from '@/db/types';

/** A record as stored in the cloud: the full local row (photos: metadata only, blob in storage). */
export interface RemoteRecord {
  tbl: string;
  id: string;
  data: unknown;
  deleted: boolean;
}
export interface RemoteRow extends RemoteRecord {
  /** Server-assigned modification time (ISO string); drives the pull cursor. */
  updated_at: string;
}

export interface Remote {
  push(rows: RemoteRecord[]): Promise<void>;
  /** Every row changed after `since` (all rows when null), oldest first. */
  pull(since: string | null): Promise<RemoteRow[]>;
  putPhoto(id: string, blob: Blob): Promise<void>;
  getPhoto(id: string): Promise<Blob>;
  deletePhoto(id: string): Promise<void>;
}

const SYNCED = new Set<string>(TABLES);
/** Re-read a little before the cursor so a write that committed late is never skipped. */
const OVERLAP_MS = 2 * 60_000;
const PUSH_BATCH = 200;

const parseKey = (tbl: string, id: string): string | number => (tbl === 'mealPlan' ? Number(id) : id);

export async function getSyncState<T>(db: ForgeDB, key: string): Promise<T | undefined> {
  return (await db.syncState.get(key))?.value as T | undefined;
}
export async function setSyncState(db: ForgeDB, key: string, value: unknown): Promise<void> {
  await db.syncState.put({ key, value });
}

/** Key-order-independent JSON (Postgres jsonb reorders object keys). */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}
const withoutBlob = (row: unknown) => {
  const { blob: _blob, ...meta } = row as Photo;
  return meta;
};

/** Uploads queued local changes. Entries changed mid-upload stay queued for the next round. */
export async function pushOutbox(db: ForgeDB, remote: Remote): Promise<number> {
  let total = 0;
  for (let round = 0; round < 100; round++) {
    const entries = await db.outbox.orderBy('ts').limit(PUSH_BATCH).toArray();
    if (!entries.length) break;
    const rows: RemoteRecord[] = [];
    for (const e of entries) {
      if (!SYNCED.has(e.tbl)) continue;
      const row: unknown = e.op === 'put' ? await db.table(e.tbl).get(parseKey(e.tbl, e.id)) : undefined;
      if (row === undefined) {
        rows.push({ tbl: e.tbl, id: e.id, data: null, deleted: true });
        if (e.tbl === 'photos') await remote.deletePhoto(e.id).catch(() => undefined);
      } else if (e.tbl === 'photos') {
        await remote.putPhoto(e.id, (row as Photo).blob);
        rows.push({ tbl: e.tbl, id: e.id, data: withoutBlob(row), deleted: false });
      } else {
        rows.push({ tbl: e.tbl, id: e.id, data: row, deleted: false });
      }
    }
    if (rows.length) await remote.push(rows);
    await db.transaction('rw', db.outbox, async () => {
      for (const e of entries) {
        const cur = await db.outbox.get(e.key);
        if (cur && cur.ts === e.ts) await db.outbox.delete(e.key);
      }
    });
    total += rows.length;
  }
  return total;
}

/**
 * Downloads cloud changes since the cursor and applies them. Normally a row with a local change still
 * queued is skipped (the local change wins on the next push); with `remoteWins` the cloud copy
 * replaces it — used on a device's first sync so a fresh install can't overwrite real history.
 */
export async function pullRemote(
  db: ForgeDB,
  remote: Remote,
  opts: { remoteWins: boolean },
): Promise<number> {
  const cursor = await getSyncState<string>(db, 'cursor');
  const since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : null;
  const rows = await remote.pull(since);
  if (!rows.length) return 0;

  // Network first: IndexedDB transactions can't stay open across a fetch.
  const blobs = new Map<string, Blob>();
  for (const r of rows) {
    if (r.tbl === 'photos' && !r.deleted && !blobs.has(r.id) && !(await db.photos.get(r.id))) {
      blobs.set(r.id, await remote.getPhoto(r.id));
    }
  }

  let applied = 0;
  const tables = [...SYNCED, OUTBOX].map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    const pending = new Set((await db.outbox.toArray()).map((e) => e.key));
    const touched: string[] = [];
    for (const r of rows) {
      if (!SYNCED.has(r.tbl)) continue;
      const k = outboxKey(r.tbl, r.id);
      if (pending.has(k) && !opts.remoteWins) continue;
      const table = db.table(r.tbl);
      const key = parseKey(r.tbl, r.id);
      const local: unknown = await table.get(key);
      if (r.deleted) {
        if (local !== undefined) {
          await table.delete(key);
          applied++;
        }
      } else {
        let next = r.data;
        if (r.tbl === 'photos') {
          const blob = blobs.get(r.id) ?? (local as Photo | undefined)?.blob;
          if (!blob) continue;
          next = { ...(r.data as object), blob };
        }
        const same =
          local !== undefined &&
          (r.tbl === 'photos'
            ? stable(withoutBlob(local)) === stable(r.data)
            : stable(local) === stable(next));
        if (!same) {
          await table.put(next);
          applied++;
        }
      }
      touched.push(k);
    }
    // Drops the entries our own writes just queued (and, with remoteWins, the overridden local ones).
    await db.outbox.bulkDelete(touched);
  });

  const newest = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), cursor ?? '');
  await setSyncState(db, 'cursor', newest);
  return applied;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  first: boolean;
}

/** One full round: (first time: pull, cloud wins) → push queued changes → pull. */
export async function syncOnce(db: ForgeDB, remote: Remote): Promise<SyncResult> {
  const first = !(await getSyncState<string>(db, 'cursor'));
  if (first) {
    // Queue everything already on this device (data may predate sync); the cloud-wins pull below
    // then drops whatever the cloud already holds, so only local-only rows get uploaded.
    await queueAll(db, [...SYNCED]);
  }
  let pulled = first ? await pullRemote(db, remote, { remoteWins: true }) : 0;
  const pushed = await pushOutbox(db, remote);
  pulled += await pullRemote(db, remote, { remoteWins: false });
  return { pushed, pulled, first };
}

/** Forget the cursor so the next sign-in starts with a cloud-wins first sync. */
export async function resetSyncState(db: ForgeDB): Promise<void> {
  await db.syncState.clear();
}
