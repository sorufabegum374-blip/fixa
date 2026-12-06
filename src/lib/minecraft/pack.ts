// Pure, browser-safe helpers that make AI-generated Bedrock packs structurally correct.
export const DAILY_PACK_LIMIT = 20;
export type PackFile = { path: string; content: string; encoding?: 'base64' };

export function isValidMinecraftVersion(value: string) {
  return /^\d{1,3}(?:\.\d{1,3}){0,3}$/.test(value.trim());
}

/** Accepts 1–4 numeric parts (e.g. "1.21", "1.21.80", "26.60.1") and returns [major, minor, patch]. */
export function normalizeVersion(value: string | undefined, fallback: [number, number, number] = [1, 21, 0]): [number, number, number] {
  const v = (value ?? '').trim();
  if (!/^\d{1,3}(?:\.\d{1,3}){0,3}$/.test(v)) return fallback;
  const [a = 0, b = 0, c = 0] = v.split('.').map(Number);
  return [a, b, c];
}

export function safePath(path: string) {
  const p = path.replace(/\\/g, '/').replace(/^\/+/, '');
  return p && !p.split('/').includes('..') && !/^[a-z]:/i.test(p) ? p : null;
}

const packRoot = (path: string) => (path.includes('/') ? path.split('/')[0] + '/' : '');

/** Rewrites every manifest with fresh UUIDs, numeric versions and correct BP↔RP dependencies. */
export function finalizePack(files: PackFile[], version: [number, number, number], uuid: () => string = () => crypto.randomUUID()) {
  const out: PackFile[] = files.flatMap((f) => { const p = safePath(f.path); return p && typeof f.content === 'string' ? [{ path: p, content: f.content, ...(f.encoding === 'base64' ? { encoding: 'base64' as const } : {}) }] : []; }).slice(0, 200);
  const manifests = out.filter((f) => f.path.split('/').pop() === 'manifest.json');
  const parsed = manifests.map((f) => {
    let m: any; try { m = JSON.parse(f.content); } catch { m = {}; }
    if (typeof m !== 'object' || !m) m = {};
    const isRP = /(^|\/)RP\//i.test(f.path) || (m.modules ?? []).some((x: any) => x?.type === 'resources');
    m.format_version = 2;
    m.header = { ...(m.header ?? {}), name: m.header?.name ?? 'Fixa Pack', description: m.header?.description ?? '', uuid: uuid(), version: [1, 0, 0], min_engine_version: version };
    const mods = Array.isArray(m.modules) && m.modules.length ? m.modules : [{ type: isRP ? 'resources' : 'data' }];
    m.modules = mods.map((x: any) => ({ ...x, type: x?.type ?? (isRP ? 'resources' : 'data'), uuid: uuid(), version: [1, 0, 0] }));
    return { file: f, m, isRP };
  });
  const rp = parsed.find((p) => p.isRP), bp = parsed.find((p) => !p.isRP);
  for (const p of parsed) {
    const keep = (Array.isArray(p.m.dependencies) ? p.m.dependencies : []).filter((d: any) => typeof d?.module_name === 'string');
    const other = p.isRP ? bp : rp;
    p.m.dependencies = other && rp && bp ? [...keep, { uuid: other.m.header.uuid, version: [1, 0, 0] }] : keep;
    if (!p.m.dependencies.length) delete p.m.dependencies;
    p.file.content = JSON.stringify(p.m, null, 2);
  }
  const warnings = out.filter((f) => f.path.endsWith('.json')).flatMap((f) => { try { JSON.parse(f.content); return []; } catch { return [`${f.path} is not valid JSON.`]; } });
  return { files: out, warnings, roots: [...new Set(manifests.map((f) => packRoot(f.path)))] };
}
