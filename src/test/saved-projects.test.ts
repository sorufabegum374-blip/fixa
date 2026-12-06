/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { archiveFileName, cleanName, copyName, deleteProject, duplicateProject, saveNewProject, saveNewVersion, versionPath, type SavedProject } from '@/lib/minecraft/saved-projects';

/** In-memory fake of the parts of the Cloud client the data layer uses, enforcing per-user ownership like RLS. */
function fakeDb(userId: string | null) {
  const tables: any = { saved_projects: [], saved_project_versions: [] };
  const files = new Map<string, string>();
  let n = 0;
  const visible = (t: string): any[] => tables[t].filter((r: any) => r.user_id === userId);
  function from(t: string) {
    const filters: [string, unknown][] = [];
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: any = {};
    const run = () => {
      const rows = visible(t).filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') {
        if (payload.user_id !== userId) return { data: null, error: { message: 'row-level security' } };
        const row: any = { id: `id${++n}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), latest_version: 0, ...payload };
        tables[t]!.push(row);
        if (t === 'saved_project_versions') { const p = tables.saved_projects.find((x: any) => x.id === row.project_id)!; p.latest_version = Math.max(p.latest_version as number, row.version as number); }
        return { data: row, error: null };
      }
      if (op === 'update') { rows.forEach((r: any) => Object.assign(r, payload)); return { data: rows, error: null }; }
      if (op === 'delete') {
        tables[t] = tables[t].filter((r: any) => !rows.includes(r));
        if (t === 'saved_projects') tables.saved_project_versions = tables.saved_project_versions.filter((v: any) => !rows.some((r: any) => r.id === v.project_id));
        return { data: null, error: null };
      }
      return { data: rows, error: null };
    };
    const q: Record<string, unknown> = {
      select: () => q, insert: (p: Record<string, unknown>) => { op = 'insert'; payload = p; return q; },
      update: (p: Record<string, unknown>) => { op = 'update'; payload = p; return q; }, delete: () => { op = 'delete'; return q; },
      eq: (k: string, v: unknown) => { filters.push([k, v]); return q; },
      order: (k: string, o: { ascending: boolean }) => { const r = run(); (r.data as any[]).sort((a: any, b: any) => (o.ascending ? 1 : -1) * (a[k]! > b[k]! ? 1 : -1)); return Promise.resolve(r); },
      single: () => Promise.resolve(run()),
      then: (res: (v: unknown) => unknown) => Promise.resolve(run()).then(res),
    };
    return q;
  }
  const storage = { from: () => ({
    upload: async (path: string, blob: Blob) => { if (!userId || !path.startsWith(userId + '/')) return { error: { message: 'denied' } }; files.set(path, await blob.text()); return { error: null }; },
    download: async (path: string) => files.has(path) && path.startsWith(userId + '/') ? { data: new Blob([files.get(path)!]), error: null } : { data: null, error: { message: 'not found' } },
    remove: async (paths: string[]) => { paths.forEach((p) => files.delete(p)); return { error: null }; },
  }) };
  const db = { from, storage, auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { db: db as any, tables, files };
}

const snap = { name: 'Nova Golem', description: 'A friendly mob', kind: 'addon' as const, files: [{ path: 'BP/manifest.json', content: '{}' }, { path: 'RP/manifest.json', content: '{}' }] };

describe('saved projects', () => {
  it('saves a new project as version 1 under the owner folder', async () => {
    const { db, files } = fakeDb('u1');
    const p = await saveNewProject(db, snap, '1.21.0');
    expect(p.latest_version).toBe(1);
    expect(files.has(versionPath('u1', p.id, 1))).toBe(true);
  });

  it('requires sign-in to save', async () => {
    const { db } = fakeDb(null);
    await expect(saveNewProject(db, snap)).rejects.toThrow(/sign in/i);
  });

  it('appends increasing versions for history', async () => {
    const { db, tables } = fakeDb('u1');
    const p = await saveNewProject(db, snap);
    const v2 = await saveNewVersion(db, p, snap);
    const v3 = await saveNewVersion(db, p, snap);
    expect([v2.version, v3.version]).toEqual([2, 3]);
    expect(tables.saved_projects[0]!.latest_version).toBe(3);
  });

  it('duplicates the latest version into a new project named "(copy)"', async () => {
    const { db, tables } = fakeDb('u1');
    const p = await saveNewProject(db, snap);
    const copy = await duplicateProject(db, p as SavedProject);
    expect(copy.name).toBe('Nova Golem (copy)');
    expect(copy.id).not.toBe(p.id);
    expect(tables.saved_projects).toHaveLength(2);
  });

  it('deletes the project, its versions and stored files', async () => {
    const { db, tables, files } = fakeDb('u1');
    const p = await saveNewProject(db, snap);
    await saveNewVersion(db, p, snap);
    await deleteProject(db, p as SavedProject);
    expect(tables.saved_projects).toHaveLength(0);
    expect(tables.saved_project_versions).toHaveLength(0);
    expect(files.size).toBe(0);
  });

  it('cannot duplicate another user\'s project', async () => {
    const owner = fakeDb('u1');
    const p = await saveNewProject(owner.db, snap);
    const intruder = fakeDb('u2');
    await expect(duplicateProject(intruder.db, p as SavedProject)).rejects.toThrow();
  });

  it('validates names and file names', () => {
    expect(() => cleanName('   ')).toThrow();
    expect(cleanName('  My   Pack ')).toBe('My Pack');
    expect(copyName('X (copy)')).toBe('X (copy) 2');
    expect(archiveFileName('Nova Golem!', 'addon', 2)).toBe('Nova_Golem_v2.mcaddon');
    expect(archiveFileName('Sky', 'resource')).toBe('Sky.mcpack');
    expect(archiveFileName('Golden Hour', 'java', 3)).toBe('Golden_Hour_v3.zip');
  });
});
