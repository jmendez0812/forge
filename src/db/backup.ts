import { z } from 'zod';
import { TABLES, type ForgeDB, type TableName } from './db';
import {
  exerciseSchema,
  foodLogSchema,
  foodSchema,
  hydrationSchema,
  labSchema,
  mealPlanDaySchema,
  measurementSchema,
  noteSchema,
  phaseSchema,
  photoMetaSchema,
  profileSchema,
  programDaySchema,
  recoverySchema,
  runSchema,
  sessionSchema,
  settingSchema,
  shakeSchema,
  supplementDefSchema,
  supplementLogSchema,
  weightSchema,
} from './types';

export const BACKUP_FORMAT = 'forge-backup';
export const BACKUP_VERSION = 1;

const photoExportSchema = photoMetaSchema.extend({ dataUrl: z.string().startsWith('data:') });

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1).max(BACKUP_VERSION),
  exportedAt: z.string(),
  tables: z.object({
    profile: z.array(profileSchema),
    phases: z.array(phaseSchema),
    weights: z.array(weightSchema),
    exercises: z.array(exerciseSchema),
    programDays: z.array(programDaySchema),
    sessions: z.array(sessionSchema),
    foods: z.array(foodSchema),
    mealPlan: z.array(mealPlanDaySchema),
    foodLogs: z.array(foodLogSchema),
    shakes: z.array(shakeSchema),
    supplementDefs: z.array(supplementDefSchema),
    supplementLogs: z.array(supplementLogSchema),
    recovery: z.array(recoverySchema),
    hydration: z.array(hydrationSchema),
    measurements: z.array(measurementSchema),
    photos: z.array(photoExportSchema),
    labs: z.array(labSchema),
    notes: z.array(noteSchema),
    runs: z.array(runSchema),
    settings: z.array(settingSchema),
  }),
});
export type Backup = z.infer<typeof backupSchema>;

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  return `data:${blob.type || 'application/octet-stream'};base64,${toBase64(buf)}`;
}

export function dataUrlToBlob(url: string): Blob {
  const [head, data] = url.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function exportAll(db: ForgeDB): Promise<Backup> {
  const tables = {} as Record<TableName, unknown[]>;
  for (const t of TABLES) {
    if (t === 'photos') continue;
    tables[t] = await db.table(t).toArray();
  }
  const photos = await db.photos.toArray();
  tables.photos = await Promise.all(
    photos.map(async ({ blob, ...meta }) => ({ ...meta, dataUrl: await blobToDataUrl(blob) })),
  );
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  } as Backup;
}

export interface ImportDiff {
  table: TableName;
  current: number;
  incoming: number;
}

export type ParseResult = { ok: true; backup: Backup; diff: ImportDiff[] } | { ok: false; error: string };

/** Validates a backup file and computes a per-table diff against the current database. */
export async function parseBackup(db: ForgeDB, raw: unknown): Promise<ParseResult> {
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `Invalid backup: ${issue.path.join('.')} — ${issue.message}` };
  }
  const diff: ImportDiff[] = [];
  for (const t of TABLES) {
    diff.push({ table: t, current: await db.table(t).count(), incoming: parsed.data.tables[t].length });
  }
  return { ok: true, backup: parsed.data, diff };
}

/** Replaces the whole database with the backup contents (atomic). */
export async function importAll(db: ForgeDB, backup: Backup): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      if (t === 'photos') {
        const rows = backup.tables.photos.map(({ dataUrl, ...meta }) => ({
          ...meta,
          blob: dataUrlToBlob(dataUrl),
        }));
        await db.photos.bulkAdd(rows);
      } else {
        await db.table(t).bulkAdd(backup.tables[t]);
      }
    }
  });
}

export function downloadJson(obj: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
