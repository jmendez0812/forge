import { ForgeDB } from '@/db/db';
import { seedIfNeeded } from '@/db/seed';
import { syncOnce, type Remote, type RemoteRecord, type RemoteRow } from './engine';

/** In-memory stand-in for Supabase: server timestamps, jsonb round-trip, photo storage. */
class MemoryRemote implements Remote {
  rows = new Map<string, RemoteRow>();
  photos = new Map<string, Blob>();
  private clock = 0;
  private ts() {
    return new Date(Date.UTC(2026, 11, 1) + ++this.clock * 1000).toISOString();
  }
  async push(rows: RemoteRecord[]) {
    for (const r of rows) {
      this.rows.set(`${r.tbl}|${r.id}`, {
        ...r,
        data: JSON.parse(JSON.stringify(r.data)),
        updated_at: this.ts(),
      });
    }
  }
  async pull(since: string | null) {
    return [...this.rows.values()]
      .filter((r) => since === null || r.updated_at > since)
      .sort((a, b) => (a.updated_at < b.updated_at ? -1 : 1));
  }
  async putPhoto(id: string, blob: Blob) {
    this.photos.set(id, blob);
  }
  async getPhoto(id: string) {
    const b = this.photos.get(id);
    if (!b) throw new Error('missing photo');
    return b;
  }
  async deletePhoto(id: string) {
    this.photos.delete(id);
  }
  live(tbl: string) {
    return [...this.rows.values()].filter((r) => r.tbl === tbl && !r.deleted);
  }
}

let n = 0;
async function device() {
  const db = new ForgeDB(`sync-test-${++n}`);
  await seedIfNeeded(db);
  return db;
}

describe('cloud sync engine', () => {
  it('two devices converge without a fresh install clobbering real history', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    await a.weights.add({ id: 'wa', date: '2026-12-01', lb: 141, source: 'manual' });
    await a.phases.update('p1', { kcalTarget: 3150 });
    await syncOnce(a, cloud);
    expect(cloud.live('weights')).toHaveLength(1);
    expect(await a.outbox.count()).toBe(0);

    // Phone B: fresh seed (p1 = 3,050) plus its own weigh-in before ever syncing.
    const b = await device();
    await b.weights.add({ id: 'wb', date: '2026-12-02', lb: 141.4, source: 'manual' });
    const r = await syncOnce(b, cloud);
    expect(r.first).toBe(true);
    expect((await b.phases.get('p1'))!.kcalTarget).toBe(3150);
    expect((await b.weights.toArray()).map((w) => w.id).sort()).toEqual(['wa', 'wb']);
    expect(await b.outbox.count()).toBe(0);

    await syncOnce(a, cloud);
    expect((await a.weights.toArray()).map((w) => w.id).sort()).toEqual(['wa', 'wb']);
    expect((await a.phases.get('p1'))!.kcalTarget).toBe(3150);
  });

  it('propagates edits and deletions both ways', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    await a.weights.add({ id: 'w1', date: '2026-12-01', lb: 140, source: 'manual' });
    await syncOnce(a, cloud);
    const b = await device();
    await syncOnce(b, cloud);

    await b.weights.update('w1', { lb: 140.6 });
    await syncOnce(b, cloud);
    await syncOnce(a, cloud);
    expect((await a.weights.get('w1'))!.lb).toBe(140.6);

    await a.weights.delete('w1');
    await syncOnce(a, cloud);
    await syncOnce(b, cloud);
    expect(await b.weights.get('w1')).toBeUndefined();
  });

  it('a queued local change wins over an older cloud copy', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    await syncOnce(a, cloud);
    const b = await device();
    await syncOnce(b, cloud);

    await a.settings.put({ key: 'workoutTime', value: '17:00' });
    await syncOnce(a, cloud);
    await b.settings.put({ key: 'workoutTime', value: '18:30' }); // edited offline, later
    await syncOnce(b, cloud);
    expect((await b.settings.get('workoutTime'))!.value).toBe('18:30');
    await syncOnce(a, cloud);
    expect((await a.settings.get('workoutTime'))!.value).toBe('18:30');
  });

  it('keeps device-only settings off the cloud', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    await a.settings.put({ key: 'fired:2026-12-01:shake', value: true });
    await a.settings.put({ key: 'lastBackupAt', value: '2026-12-01' });
    await syncOnce(a, cloud);
    const keys = cloud.live('settings').map((r) => r.id);
    expect(keys).not.toContain('fired:2026-12-01:shake');
    expect(keys).not.toContain('lastBackupAt');
    expect(keys).not.toContain('seedVersion');
    expect(keys).toContain('workoutTime');
  });

  it('syncs progress photos through storage', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    const bytes = new Uint8Array([1, 2, 3, 250]);
    await a.photos.add({
      id: 'ph1',
      date: '2026-12-01',
      angle: 'front',
      blob: new Blob([bytes], { type: 'image/jpeg' }),
    });
    await syncOnce(a, cloud);
    expect(cloud.photos.has('ph1')).toBe(true);
    expect(JSON.stringify(cloud.live('photos')[0].data)).not.toContain('blob');

    const b = await device();
    await syncOnce(b, cloud);
    const p = (await b.photos.get('ph1'))!;
    expect(new Uint8Array(await p.blob.arrayBuffer())).toEqual(bytes);

    await b.photos.delete('ph1');
    await syncOnce(b, cloud);
    expect(cloud.photos.has('ph1')).toBe(false);
  });

  it('uploads history that existed before sync was set up', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    await a.weights.add({ id: 'old', date: '2026-11-01', lb: 139.5, source: 'manual' });
    await a.outbox.clear(); // as on a database created before the outbox existed
    await syncOnce(a, cloud);
    expect(cloud.live('weights').map((r) => r.id)).toEqual(['old']);
    expect(cloud.live('phases').length).toBeGreaterThan(0);
  });

  it('an idle re-sync changes nothing', async () => {
    const cloud = new MemoryRemote();
    const a = await device();
    await syncOnce(a, cloud);
    const again = await syncOnce(a, cloud);
    expect(again).toEqual({ pushed: 0, pulled: 0, first: false });
  });
});
