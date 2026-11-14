import { placeholderPng } from './png';
import { compatibilityNotes, profile, type Ver } from './registry';
import { validateJavaShader } from './java-shader';
import type { PackFile } from './pack';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export interface Report { errors: string[]; warnings: string[] }
const parse = (s: string) => { try { return JSON.parse(s); } catch { return undefined; } };
const root = (p: string) => (p.includes('/') ? p.split('/')[0] + '/' : '');

/** Collects texture paths referenced by resource files (atlases and client entities). */
function textureRefs(files: PackFile[]) {
  const refs = new Map<string, string>();
  for (const f of files) {
    if (!f.path.endsWith('.json')) continue;
    const j = parse(f.content); if (!j) continue;
    const r = root(f.path), add = (t: unknown) => { if (typeof t === 'string' && t.startsWith('textures/')) refs.set(r + t + '.png', f.path); };
    if (/item_texture\.json$|terrain_texture\.json$/.test(f.path)) for (const v of Object.values(j.texture_data ?? {}) as any[]) { const t = v?.textures; (Array.isArray(t) ? t : [t]).forEach((x: any) => add(typeof x === 'object' ? x?.path : x)); }
    const desc = j['minecraft:client_entity']?.description ?? j['minecraft:attachable']?.description;
    if (desc?.textures) Object.values(desc.textures).forEach(add);
  }
  return refs;
}

/** Asset Manager: adds placeholder PNGs for every referenced texture the AI could not supply. */
export function addMissingTextures(files: PackFile[]) {
  const have = new Set(files.map((f) => f.path)), added: string[] = [];
  for (const path of textureRefs(files).keys()) if (!have.has(path)) { files.push({ path, content: placeholderPng(path), encoding: 'base64' }); added.push(path); }
  return added;
}

/** Applies registry versions to script dependencies so generated scripts never request unknown modules. */
export function pinScriptVersions(files: PackFile[], v: Ver) {
  const versions = profile(v).script;
  for (const f of files) {
    if (!f.path.endsWith('manifest.json')) continue;
    const m = parse(f.content); if (!m?.modules?.some((x: any) => x.type === 'script')) continue;
    m.modules = m.modules.map((x: any) => (x.type === 'script' ? { ...x, language: 'javascript', entry: x.entry ?? 'scripts/main.js' } : x));
    m.dependencies = (m.dependencies ?? []).filter((d: any) => !d.module_name || versions[d.module_name]).map((d: any) => (d.module_name ? { module_name: d.module_name, version: versions[d.module_name] } : d));
    if (!m.dependencies.some((d: any) => d.module_name === '@minecraft/server')) m.dependencies.push({ module_name: '@minecraft/server', version: versions['@minecraft/server'] });
    f.content = JSON.stringify(m, null, 2);
  }
}

export function validatePack(files: PackFile[], v: Ver, kind = ''): Report {
  if (kind === 'java') return validateJavaShader(files);
  const errors: string[] = [], warnings: string[] = [...compatibilityNotes(v, kind)];
  const paths = new Set(files.map((f) => f.path));
  for (const f of files) {
    if (f.path.endsWith('.material.bin')) errors.push(`${f.path}: custom material shaders are not supported on RenderDragon.`);
    if (f.path.endsWith('.json') && parse(f.content) === undefined) errors.push(`${f.path} is not valid JSON.`);
    if (f.path.endsWith('.js') && /\bimport\s+.*from\s+['"](?!@minecraft\/|\.)/.test(f.content)) warnings.push(`${f.path} imports a package Bedrock cannot load.`);
  }
  const manifests = files.filter((f) => f.path.split('/').pop() === 'manifest.json').map((f) => ({ f, m: parse(f.content) })).filter((x) => x.m);
  if (!manifests.length) errors.push('No manifest.json found.');
  const seen = new Set<string>(), headers = new Set(manifests.map((x) => x.m.header?.uuid));
  for (const { f, m } of manifests) {
    const ids = [m.header?.uuid, ...(m.modules ?? []).map((x: any) => x.uuid)];
    for (const id of ids) { if (!UUID.test(id ?? '')) errors.push(`${f.path}: invalid UUID "${id}".`); else if (seen.has(id)) errors.push(`${f.path}: duplicate UUID ${id}.`); seen.add(id); }
    const mev = m.header?.min_engine_version;
    if (!Array.isArray(mev) || mev.length !== 3 || mev.some((n: unknown) => typeof n !== 'number')) errors.push(`${f.path}: min_engine_version must be three numbers.`);
    for (const d of m.dependencies ?? []) if (d.uuid && !headers.has(d.uuid)) warnings.push(`${f.path}: depends on pack ${d.uuid}, which is not included.`);
    for (const x of m.modules ?? []) if (x.type === 'script' && !paths.has(root(f.path) + (x.entry ?? ''))) errors.push(`${f.path}: script entry ${x.entry} is missing.`);
    if (m.capabilities?.includes?.('pbr') && !profile(v).vibrantVisuals) warnings.push(`${f.path}: the "pbr" capability needs Bedrock 1.21.90+.`);
  }
  for (const [tex, from] of textureRefs(files)) if (!paths.has(tex)) warnings.push(`${from}: texture ${tex} is missing.`);
  return { errors, warnings };
}
