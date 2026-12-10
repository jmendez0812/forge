import type { DBCore, DBCoreMutateRequest, Dexie, Middleware } from 'dexie';

export const OUTBOX = 'outbox';

/** One pending local change, keyed by table + primary key; later writes overwrite earlier ones. */
export interface OutboxEntry {
  key: string;
  tbl: string;
  id: string;
  op: 'put' | 'del';
  /** Monotonic within a session; used to tell whether an entry changed while it was being pushed. */
  ts: number;
}

export const outboxKey = (tbl: string, id: string) => `${tbl}\u0001${id}`;

/** Device-specific settings that never leave the device. */
export function isLocalOnly(tbl: string, id: string): boolean {
  return (
    tbl === 'settings' &&
    (id.startsWith('fired:') || id === 'installDismissed' || id === 'lastBackupAt' || id === 'seedVersion')
  );
}

let seq = 0;
const nextTs = () => Date.now() * 1000 + (seq = (seq + 1) % 1000);

/** Queues every existing row of the given tables (keeps entries already queued). */
export async function queueAll(db: Dexie, tables: readonly string[]): Promise<void> {
  const outbox = db.table<OutboxEntry, string>(OUTBOX);
  for (const tbl of tables) {
    const keys = await db.table(tbl).toCollection().primaryKeys();
    const queued = new Set(await outbox.where('key').startsWith(outboxKey(tbl, '')).primaryKeys());
    const entries: OutboxEntry[] = [];
    for (const k of keys) {
      const id = String(k);
      const key = outboxKey(tbl, id);
      if (!isLocalOnly(tbl, id) && !queued.has(key)) entries.push({ key, tbl, id, op: 'put', ts: nextTs() });
    }
    if (entries.length) await outbox.bulkPut(entries);
  }
}

/**
 * Records every write to a synced table into the outbox, inside the same transaction, so a change
 * can't be committed without also being queued for upload.
 */
export function outboxMiddleware(synced: ReadonlySet<string>): Middleware<DBCore> {
  return {
    stack: 'dbcore',
    name: 'forge-outbox',
    create(down) {
      return {
        ...down,
        transaction(stores, mode, options) {
          const withOutbox =
            mode === 'readwrite' && !stores.includes(OUTBOX) && stores.some((s) => synced.has(s))
              ? [...stores, OUTBOX]
              : stores;
          return down.transaction(withOutbox, mode, options);
        },
        table(name) {
          const table = down.table(name);
          if (!synced.has(name)) return table;
          const keyPath = table.schema.primaryKey.keyPath as string;
          return {
            ...table,
            async mutate(req: DBCoreMutateRequest) {
              let keys: readonly unknown[];
              let op: OutboxEntry['op'];
              if (req.type === 'deleteRange') {
                const found = await table.query({
                  trans: req.trans,
                  values: false,
                  query: { index: table.schema.primaryKey, range: req.range },
                });
                keys = found.result;
                op = 'del';
              } else if (req.type === 'delete') {
                keys = req.keys;
                op = 'del';
              } else {
                keys = req.keys ?? req.values.map((v) => (v as Record<string, unknown>)[keyPath]);
                op = 'put';
              }
              const res = await table.mutate(req);
              const values: OutboxEntry[] = [];
              for (const k of keys) {
                if (k === undefined || k === null) continue;
                const id = String(k);
                if (isLocalOnly(name, id)) continue;
                values.push({ key: outboxKey(name, id), tbl: name, id, op, ts: nextTs() });
              }
              if (values.length) await down.table(OUTBOX).mutate({ type: 'put', trans: req.trans, values });
              return res;
            },
          };
        },
      };
    },
  };
}
