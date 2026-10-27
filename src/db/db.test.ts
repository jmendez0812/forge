import { exportAll, importAll, parseBackup } from './backup';
import { ForgeDB, TABLES } from './db';
import { resetAll, seedIfNeeded, SEED_VERSION } from './seed';

let n = 0;
const fresh = () => new ForgeDB(`forge-test-${++n}`);

describe('database seed + backup', () => {
  it('seeds once, versioned', async () => {
    const db = fresh();
    expect(await seedIfNeeded(db)).toBe(SEED_VERSION);
    const ex = await db.exercises.count();
    expect(ex).toBeGreaterThanOrEqual(80);
    expect(await db.phases.count()).toBe(8);
    expect(await db.mealPlan.count()).toBe(7);
    await seedIfNeeded(db);
    expect(await db.exercises.count()).toBe(ex);
  });

  it('export → wipe → import restores everything including photos', async () => {
    const db = fresh();
    await seedIfNeeded(db);
    await db.weights.add({ id: 'w1', date: '2026-10-26', lb: 140, source: 'manual' });
    const bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 250]);
    await db.photos.add({
      id: 'ph1',
      date: '2026-10-26',
      angle: 'front',
      blob: new Blob([bytes], { type: 'image/jpeg' }),
    });

    const backup = JSON.parse(JSON.stringify(await exportAll(db)));
    await resetAll(db);
    expect(await db.weights.count()).toBe(0);
    expect(await db.photos.count()).toBe(0);

    const parsed = await parseBackup(db, backup);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.diff.find((d) => d.table === 'weights')).toMatchObject({ current: 0, incoming: 1 });
    await importAll(db, parsed.backup);

    expect((await db.weights.get('w1'))!.lb).toBe(140);
    const photo = (await db.photos.get('ph1'))!;
    expect(new Uint8Array(await photo.blob.arrayBuffer())).toEqual(bytes);
    for (const t of TABLES) {
      expect(await db.table(t).count()).toBe(backup.tables[t].length);
    }
  });

  it('second big shake in a day returns a GI warning (but still logs)', async () => {
    // actions.ts writes to the app's singleton DB.
    const { logShake } = await import('./actions');
    const { db: appDb } = await import('./db');
    await seedIfNeeded(appDb);
    const classic = (await appDb.shakes.get('classic'))!;
    const lean = (await appDb.shakes.get('lean'))!;
    expect((await logShake(classic, '2026-10-26')).giWarning).toBe(false);
    expect((await logShake(lean, '2026-10-26')).giWarning).toBe(false);
    expect((await logShake(classic, '2026-10-26')).giWarning).toBe(true);
    expect(await appDb.foodLogs.where('date').equals('2026-10-26').count()).toBe(3);
  });

  it('rejects malformed backups', async () => {
    const db = fresh();
    expect((await parseBackup(db, { format: 'nope' })).ok).toBe(false);
  });

  it('seed contains no peptide/hormone dosing and no personal identifiers', async () => {
    const db = fresh();
    await seedIfNeeded(db);
    const dump = JSON.stringify(await exportAll(db)).toLowerCase();
    for (const banned of [
      'peptide',
      'bpc-157',
      'tb-500',
      'mcg',
      'testosterone cypionate',
      'hgh',
      'ipamorelin',
      'accession',
      'phone',
      'dr.',
    ]) {
      expect(dump).not.toContain(banned);
    }
    expect(dump).not.toMatch(/\(\d{3}\)\s?\d{3}-\d{4}/);
  });
});
