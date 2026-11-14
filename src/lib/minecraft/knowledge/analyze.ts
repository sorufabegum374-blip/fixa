// Knowledge analyzers: turn the files of an imported pack / shader / world into a compact KnowledgeEntry that
// describes its ARCHITECTURE (layout, wiring, dependencies) and its CONVENTIONS (identifiers, components, events,
// GLSL stages, Vibrant Visuals JSON shapes). Pure and browser-safe; all heuristics, no AI calls.
import { VIBRANT_FILE, stripJsonc } from '../autofix';
import { parseLevelDat } from './nbt';
import type { ImportedFile, Insight, KnowledgeEntry, SourceKind, Template } from './types';

// ───────────── helpers ─────────────
const jsonOf = (f: ImportedFile): any => { if (f.text === undefined) return undefined; try { return JSON.parse(f.text); } catch { try { return JSON.parse(stripJsonc(f.text)); } catch { return undefined; } } };
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const uniq = <T,>(a: T[]) => [...new Set(a)];
const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
const baseOf = (p: string) => p.split('/').pop() ?? p;
const stripSub = (rel: string) => rel.replace(/^subpacks\/[^/]+\//, '');
const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };

/** counts occurrences, returns the n most common as "key (count)" */
function freq(items: Iterable<string>, n: number): string[] {
  const m = new Map<string, number>(); for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([k, c]) => (c > 1 ? `${k} (${c})` : k));
}

/** Keeps the exact key names and value shapes of a JSON file but shortens long arrays and strings. */
export function shrinkJson(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) { const head = v.slice(0, 3).map((x) => shrinkJson(x, depth + 1)); return v.length > 3 ? [...head, `…+${v.length - 3} more`] : head; }
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>), out: Record<string, unknown> = {};
    for (const [k, x] of entries.slice(0, 24)) out[k] = depth > 7 ? '…' : shrinkJson(x, depth + 1);
    if (entries.length > 24) out['…'] = `+${entries.length - 24} more keys`;
    return out;
  }
  return typeof v === 'string' && v.length > 80 ? v.slice(0, 79) + '…' : v;
}
const template = (f: ImportedFile, role: string, label: string, max = 1500): Template | undefined => {
  const j = jsonOf(f); if (j === undefined) return undefined;
  return { path: label, role, json: clip(JSON.stringify(shrinkJson(j)), max) };
};
/** A typical file of a group: not the smallest (often empty), not the biggest. */
const typical = <T extends { f: ImportedFile }>(list: T[], prefer?: RegExp): T | undefined => {
  if (!list.length) return undefined;
  const hit = prefer ? list.find((x) => prefer.test(baseOf(x.f.path))) : undefined;
  if (hit) return hit;
  return [...list].sort((a, b) => a.f.size - b.f.size)[Math.floor((list.length - 1) * 0.35)];
};
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w));

// ───────────── pack detection ─────────────
interface Pack { root: string; role: 'RP' | 'BP' | 'OTHER'; manifest: any; files: ImportedFile[] }
interface Item { f: ImportedFile; rel: string; role: Pack['role']; pack: Pack }

function findPacks(files: ImportedFile[]): Pack[] {
  const packs: Pack[] = [];
  for (const f of files) {
    if (!/(^|\/)manifest\.json$/.test(f.path)) continue;
    const m = jsonOf(f); if (!m?.header || !Array.isArray(m.modules)) continue;
    const types = m.modules.map((x: any) => x?.type);
    const role = types.includes('resources') ? 'RP' : types.some((t: unknown) => t === 'data' || t === 'script' || t === 'client_data') ? 'BP' : 'OTHER';
    packs.push({ root: dirOf(f.path), role, manifest: m, files: [] });
  }
  for (const f of files) {
    let best: Pack | undefined;
    for (const p of packs) if (f.path.startsWith(p.root) && (!best || p.root.length > best.root.length)) best = p;
    best?.files.push(f);
  }
  return packs;
}
const items = (pack: Pack): Item[] => pack.files.map((f) => ({ f, rel: f.path.slice(pack.root.length), role: pack.role, pack }));

// ───────────── Bedrock add-on / behavior / resource ─────────────
const CATS: [string, RegExp][] = [
  ['entities', /^entities\/.+\.json$/], ['client entities', /^entity\/.+\.json$/], ['items', /^items\/.+\.json$/], ['blocks', /^blocks\/.+\.json$/],
  ['recipes', /^recipes\/.+\.json$/], ['loot tables', /^loot_tables\/.+\.json$/], ['spawn rules', /^spawn_rules\/.+\.json$/], ['trading', /^trading\/.+\.json$/],
  ['functions', /^functions\/.+\.mcfunction$/], ['features', /^features\/.+\.json$/], ['feature rules', /^feature_rules\/.+\.json$/], ['structures', /^structures\/.+/],
  ['biomes', /^biomes\/.+\.json$/], ['animations', /^animations\/.+\.json$/], ['animation controllers', /^animation_controllers\/.+\.json$/],
  ['render controllers', /^render_controllers\/.+\.json$/], ['models', /^models\/.+\.json$/], ['particles', /^particles\/.+\.json$/], ['attachables', /^attachables\/.+\.json$/],
  ['textures', /^textures\/.+\.(?:png|tga|jpe?g)$/i], ['sounds', /^sounds\/.+/], ['ui', /^ui\/.+/], ['lang files', /^texts\/.+\.lang$/], ['scripts', /^scripts\/.+\.(?:m?js|ts)$/],
  ['fogs', /^fogs\/.+\.json$/], ['materials', /^materials\/.+/],
];
const VV_CATS: [string, RegExp][] = [
  ['atmospherics', /^atmospherics\/.+\.json$/], ['lighting', /^lighting\/.+\.json$/], ['local_lighting', /^local_lighting\/.+\.json$/], ['color_grading', /^color_grading\/.+\.json$/],
  ['water', /^water\/.+\.json$/], ['pbr', /^pbr\/.+\.json$/], ['cubemaps', /^cubemaps\/.+\.json$/],
];
const VV_REFS = ['atmosphere_identifier', 'color_grading_identifier', 'lighting_identifier', 'water_identifier'];

function descIdentifiers(j: any): string[] {
  const ids: string[] = [];
  for (const v of Object.values(obj(j))) { const id = obj(v)['description']?.identifier; if (typeof id === 'string') ids.push(id); }
  return ids;
}
function componentsOf(j: any, key: string): string[] {
  const root = obj(j[key]), out = Object.keys(obj(root['components']));
  for (const g of Object.values(obj(root['component_groups']))) out.push(...Object.keys(obj(g)));
  for (const b of Array.isArray(root['permutations']) ? root['permutations'] : []) out.push(...Object.keys(obj(b?.components)));
  return out;
}

function bedrockEntry(group: Pack[], title: string, origin: string | undefined, now: string): KnowledgeEntry {
  const all = group.flatMap(items);
  const label = (i: Item) => `${i.role}/${stripSub(i.rel) === i.rel ? i.rel : i.rel}`;
  const counts = new Map<string, Map<string, number>>(); // role -> category -> n
  for (const i of all) for (const [name, re] of CATS) if (re.test(stripSub(i.rel))) { const m = counts.get(i.role) ?? new Map<string, number>(); m.set(name, (m.get(name) ?? 0) + 1); counts.set(i.role, m); break; }
  const total = (name: string) => [...counts.values()].reduce((s, m) => s + (m.get(name) ?? 0), 0);

  const architecture: string[] = [], insights: Insight[] = [], templates: Template[] = [], tags = new Set<string>(), limits: string[] = [];

  // packs, versions, capabilities, dependencies
  for (const p of group) {
    const h = obj(p.manifest.header), mods = (p.manifest.modules as any[]).map((m) => m?.type).filter(Boolean);
    const ver = Array.isArray(h['min_engine_version']) ? h['min_engine_version'].join('.') : typeof h['min_engine_version'] === 'string' ? h['min_engine_version'] : 'not set';
    const caps = Array.isArray(p.manifest.capabilities) ? p.manifest.capabilities.join(', ') : '';
    architecture.push(`${p.role} "${clip(String(h['name'] ?? 'unnamed'), 50)}": modules ${mods.join(' + ') || 'none'}, format_version ${p.manifest.format_version ?? '?'}, min engine ${ver}${caps ? `, capabilities ${caps}` : ''}.`);
    const deps = (Array.isArray(p.manifest.dependencies) ? p.manifest.dependencies : []).map((d: any) => (d?.module_name ? `${d.module_name}@${d.version}` : d?.uuid ? 'pack dependency (uuid)' : '')).filter(Boolean);
    if (deps.length) architecture.push(`${p.role} dependencies: ${deps.join(', ')}.`);
    if (Array.isArray(p.manifest.subpacks) && p.manifest.subpacks.length) architecture.push(`${p.role} subpacks (quality presets): ${p.manifest.subpacks.map((s: any) => `${s?.name} [memory ${s?.memory_tier ?? '?'}]`).join(', ')}.`);
    const mf = p.files.find((f) => f.path === p.root + 'manifest.json'); const t = mf && template(mf, 'manifest', `${p.role}/manifest.json`, 1100); if (t) templates.push(t);
  }
  for (const [role, m] of counts) architecture.push(`${role} content: ${[...m].map(([k, n]) => `${n} ${k}`).join(', ')}.`);

  // identifiers, format versions, components
  const nsCount: string[] = [], fv = new Map<string, Map<string, number>>(), comp: Record<string, string[]> = { entity: [], item: [], block: [] };
  const entities = new Map<string, Item>(), clients = new Map<string, Item>();
  for (const i of all) {
    if (!i.rel.endsWith('.json') || i.f.text === undefined) continue;
    const r = stripSub(i.rel), j = jsonOf(i.f); if (!j) continue;
    const folder = r.split('/')[0]!;
    if (typeof j.format_version === 'string' && ['entities', 'entity', 'items', 'blocks', 'recipes', 'spawn_rules', 'loot_tables'].includes(folder)) { const m = fv.get(folder) ?? new Map<string, number>(); m.set(j.format_version, (m.get(j.format_version) ?? 0) + 1); fv.set(folder, m); }
    for (const [key, kind] of [['minecraft:entity', 'entity'], ['minecraft:item', 'item'], ['minecraft:block', 'block']] as const) {
      if (j[key]) { const id = j[key].description?.identifier; if (typeof id === 'string') { nsCount.push(id.split(':')[0]!); if (kind === 'entity') entities.set(id, i); } comp[kind]!.push(...componentsOf(j, key)); }
    }
    const cid = j['minecraft:client_entity']?.description?.identifier; if (typeof cid === 'string') clients.set(cid, i);
  }
  const ns = freq(nsCount.filter((n) => n !== 'minecraft'), 4);
  if (ns.length) insights.push({ topic: 'Identifiers', text: `Custom identifiers use the namespace ${ns.join(', ')} (format namespace:name, lowercase).` });
  if (fv.size) insights.push({ topic: 'format_version per folder', text: [...fv].map(([k, m]) => `${k}=${[...m.keys()].join('/')}`).join(', ') + '.' });
  for (const [kind, list] of Object.entries(comp)) if (list.length) insights.push({ topic: `Common ${kind} components`, text: freq(list, 12).join(', ') + '.' });
  const molang = freq(all.filter((i) => /^(?:animations|animation_controllers|render_controllers|entity|attachables)\//.test(stripSub(i.rel)) && i.f.text).flatMap((i) => [...i.f.text!.matchAll(/\b(?:query|q)\.[a-z_]+/gi)].map((m) => m[0]!.toLowerCase().replace(/^q\./, 'query.'))), 10);
  if (molang.length) insights.push({ topic: 'Molang queries used', text: molang.join(', ') + '.' });

  // wiring example: server entity -> client entity -> geometry / render controller / texture
  for (const [id, srv] of entities) {
    const cl = clients.get(id); if (!cl) continue;
    const d = obj(jsonOf(cl.f)?.['minecraft:client_entity']?.description);
    insights.push({ topic: 'Entity wiring example', text: `${id}: ${label(srv)} → ${label(cl)} → geometry ${Object.values(obj(d['geometry'])).slice(0, 2).join(', ') || '?'}; render controller ${JSON.stringify(d['render_controllers'] ?? []).slice(0, 80)}; texture ${Object.values(obj(d['textures'])).slice(0, 1).join(', ') || '?'}; ${Object.keys(obj(d['animations'])).length} animation keys.` });
    break;
  }
  const pick = (cat: string, role: Item['role'], key: string, text: string, prefer?: RegExp) => {
    const re = CATS.find(([n]) => n === cat)![1];
    const c = all.filter((i) => i.role === role && i.f.text !== undefined && re.test(stripSub(i.rel)));
    const hit = typical(c, prefer); const t = hit && template(hit.f, key, label(hit), 1400); if (t) { t.role = `${key} — ${text}`; templates.push(t); }
  };
  pick('entities', 'BP', 'entity', 'server-side mob definition'); pick('client entities', 'RP', 'client_entity', 'client-side mob definition');
  pick('items', 'BP', 'item', 'custom item'); pick('blocks', 'BP', 'block', 'custom block'); pick('recipes', 'BP', 'recipe', 'crafting recipe'); pick('spawn rules', 'BP', 'spawn_rules', 'spawning');

  // Script API
  const scriptItems = all.filter((i) => /^scripts\/.+\.(?:m?js|ts)$/.test(stripSub(i.rel)) && i.f.text !== undefined);
  if (scriptItems.length) { scriptInsights(scriptItems.map((i) => ({ path: label(i), text: i.f.text! })), insights, architecture, tags); }

  // Vibrant Visuals
  const vv = vibrantInsights(all, label, insights, architecture, templates, tags, limits);

  // kinds
  const hasBP = group.some((p) => p.role === 'BP'), hasRP = group.some((p) => p.role === 'RP');
  const gameplay = total('entities') + total('items') + total('blocks') + total('recipes') + total('spawn rules') + total('functions') + total('features');
  const kinds: SourceKind[] = [];
  if (vv && gameplay === 0) kinds.push('vibrant-visuals');
  if (hasBP && hasRP && gameplay > 0) kinds.push('bedrock-addon');
  else if (hasBP && gameplay > 0) kinds.push('bedrock-behavior');
  if (scriptItems.length && !kinds.includes('bedrock-script')) kinds.push('bedrock-script');
  if (hasRP && !hasBP && !kinds.length) kinds.push('bedrock-resource');
  if (hasBP && !kinds.length) kinds.push('bedrock-behavior');
  if (vv && !kinds.includes('vibrant-visuals')) kinds.push('vibrant-visuals');
  if (!kinds.length) kinds.push('bedrock-resource');
  for (const k of kinds) tags.add(k);
  for (const n of nsCount) tags.add(n);
  for (const [, m] of counts) for (const k of m.keys()) tags.add(k);
  for (const w of words(title)) tags.add(w);

  const parts = [...counts.values()].flatMap((m) => [...m].filter(([k]) => ['entities', 'items', 'blocks', 'recipes', 'scripts'].includes(k)).map(([k, n]) => `${n} ${k}`));
  const vvCount = all.filter((i) => i.role !== 'BP' && VIBRANT_FILE.test(stripSub(i.rel))).length;
  const summary = kinds[0] === 'vibrant-visuals' ? `Vibrant Visuals pack "${title}" (${vvCount} Vibrant Visuals files${group.some((p) => Array.isArray(p.manifest.subpacks) && p.manifest.subpacks.length) ? ', with subpack variants' : ''}).` : `${kinds[0]!.replace(/-/g, ' ')} "${title}"${parts.length ? ` with ${uniq(parts).join(', ')}` : ''}${vv ? ' and Vibrant Visuals files' : ''}.`;
  if (all.some((i) => /\.(?:material\.bin|\.bin)$/.test(i.rel))) limits.push('Contains compiled .material.bin files; they are binary and were not analyzed.');
  return finish({ title, kinds, tags, origin, summary, architecture, insights, templates, limits, files: all.map((i) => i.f), now });
}

// ───────────── Script API ─────────────
function scriptInsights(src: { path: string; text: string }[], insights: Insight[], architecture: string[], tags: Set<string>) {
  const mods = new Set<string>(), localImports = new Map<string, number>(), events: string[] = [], sys: string[] = [], comps: string[] = [], misc = new Set<string>();
  let lines = 0, ts = false;
  for (const s of src) {
    lines += s.text.split('\n').length; if (/\.ts$/.test(s.path)) ts = true;
    for (const m of s.text.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)) { const t = m[1]!; if (t.startsWith('@minecraft/')) mods.add(t); else if (t.startsWith('.')) localImports.set(s.path, (localImports.get(s.path) ?? 0) + 1); }
    for (const m of s.text.matchAll(/\b(after|before)Events\.(\w+)/g)) events.push(`${m[1]}Events.${m[2]}`);
    for (const m of s.text.matchAll(/\bsystem\.(\w+)\s*\(/g)) sys.push(`system.${m[1]}`);
    for (const m of s.text.matchAll(/getComponent\(\s*['"](?:minecraft:)?([\w.]+)['"]/g)) comps.push(m[1]!);
    if (/(?:set|get)DynamicProperty/.test(s.text)) misc.add('dynamic properties for persistent data');
    if (/\b(?:ActionFormData|ModalFormData|MessageFormData)\b/.test(s.text)) misc.add('UI forms (@minecraft/server-ui)');
    if (/scriptEventReceive|runCommand/.test(s.text)) misc.add('script events / commands');
    if (/registerCustomComponent|blockComponentRegistry|itemComponentRegistry/.test(s.text)) misc.add('custom components (startup registration)');
    if (/\bworldInitialize|\bstartup\b/.test(s.text)) misc.add('startup / world initialize hooks');
  }
  architecture.push(`Scripts: ${src.length} file(s), about ${lines} lines${ts ? ', TypeScript (needs compiling to JavaScript before use)' : ''}; ${localImports.size} module(s) import local files; API modules ${[...mods].join(', ') || 'none'}.`);
  const ev = freq(events, 12); if (ev.length) insights.push({ topic: 'Script events subscribed', text: ev.join(', ') + '.' });
  const sy = freq(sys, 6); if (sy.length) insights.push({ topic: 'Scheduling', text: sy.join(', ') + '.' });
  const cp = freq(comps, 8); if (cp.length) insights.push({ topic: 'Entity/item components read in scripts', text: cp.join(', ') + '.' });
  if (misc.size) insights.push({ topic: 'Script features', text: [...misc].join('; ') + '.' });
  for (const e of events) tags.add(e.split('.')[1]!.toLowerCase());
  for (const m of mods) tags.add(m.replace('@minecraft/', ''));
  tags.add('script'); tags.add('javascript');
}

// ───────────── Vibrant Visuals ─────────────
function vibrantInsights(all: Item[], label: (i: Item) => string, insights: Insight[], architecture: string[], templates: Template[], tags: Set<string>, limits: string[]): boolean {
  const vvItems = all.filter((i) => i.role !== 'BP' && VIBRANT_FILE.test(stripSub(i.rel)));
  if (!vvItems.length) return false;
  tags.add('vibrant visuals'); tags.add('pbr'); tags.add('shader');
  const defined = new Set<string>();
  for (const [name, re] of VV_CATS) {
    const list = vvItems.filter((i) => re.test(stripSub(i.rel)) && i.f.text !== undefined);
    if (!list.length) continue;
    tags.add(name);
    const ids: string[] = [], tops = new Set<string>();
    for (const i of list) { const j = jsonOf(i.f); if (!j) continue; ids.push(...descIdentifiers(j)); for (const [k, v] of Object.entries(obj(j)).slice(0, 6)) tops.add(k === 'format_version' ? `format_version ${String(v)}` : `${k}{${Object.keys(obj(v)).slice(0, 10).join(',')}}`); }
    ids.forEach((x) => defined.add(x));
    const names = uniq(list.map((i) => baseOf(i.rel).replace(/\.json$/, ''))), inSub = list.filter((i) => /^subpacks\//.test(i.rel)).length;
    const vers = uniq(list.map((i) => String(jsonOf(i.f)?.format_version ?? '')).filter(Boolean));
    insights.push({ topic: `Vibrant Visuals: ${name}`, text: `${list.length} file(s)${inSub ? ` (${inSub} inside subpacks, one per variant)` : ''} [${clip(names.slice(0, 14).join(', '), 140)}]. format_version ${vers.join('/') || '?'}. Structure: ${clip([...tops].join(' | '), 300)}.${ids.length ? ` Identifiers e.g. ${uniq(ids).slice(0, 4).join(', ')}.` : ''}` });
    const hit = typical(list, /^(?:global|default|overworld|atmospherics|lighting|color_grading|water)\.json$/); const t = hit && template(hit.f, `vibrant ${name}`, label(hit), 1900); if (t) templates.push(t);
  }
  // subpacks: variants that override base files (e.g. water modes, quality presets)
  const subs = new Map<string, Set<string>>();
  for (const i of all) { const m = i.rel.match(/^subpacks\/([^/]+)\/([^/]+)\//); if (m) { const set = subs.get(m[1]!) ?? new Set<string>(); set.add(m[2]!); subs.set(m[1]!, set); } }
  if (subs.size) { const shapes = freq([...subs.values()].map((x) => [...x].sort().join(' + ')), 3); insights.push({ topic: 'Subpacks (variants)', text: `${subs.size} subpack folder(s) (e.g. ${[...subs.keys()].slice(0, 4).join(', ')}). Each overrides base files: ${shapes.join('; ')}. Players choose one in pack settings; the manifest "subpacks" list names them with memory_tier.` }); tags.add('subpacks'); }
  // biome wiring
  const biomes = all.filter((i) => /\.client_biome\.json$/.test(i.rel) && i.f.text !== undefined), refs: string[] = []; let wired = 0;
  for (const b of biomes) {
    const j = jsonOf(b.f); if (!j) continue; let hit = false;
    const walk = (v: unknown): void => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (VV_REFS.includes(k) && typeof x === 'string') { hit = true; refs.push(k); } else walk(x); } };
    walk(j); if (hit) wired++;
  }
  if (biomes.length) { insights.push({ topic: 'Vibrant Visuals: per-biome wiring', text: `${wired}/${biomes.length} biomes/*.client_biome.json files point at pack-defined settings (${freq(refs, 4).join(', ') || 'none'}). Dimension variants by file name: ${uniq(biomes.map((b) => baseOf(b.rel)).filter((n) => /end|nether|hell/.test(n))).slice(0, 4).join(', ') || 'none seen'}.` }); const b0 = typical(biomes.filter((b) => /identifier/.test(b.f.text!)), undefined); const t = b0 && template(b0.f, 'client_biome wiring', label(b0), 1200); if (t) templates.push(t); }
  // texture sets + MER
  const sets = vvItems.filter((i) => /\.texture_set\.json$/i.test(i.rel) && i.f.text !== undefined), mer = vvItems.filter((i) => /_mer\.(?:png|tga)$/i.test(i.rel));
  if (sets.length || mer.length) {
    const keys: string[] = [], roots: string[] = [];
    for (const s of sets) { const set = obj(jsonOf(s.f)?.['minecraft:texture_set']); keys.push(...Object.keys(set)); const m = s.rel.match(/^textures\/(\w+)\//); if (m) roots.push(m[1]!); }
    insights.push({ topic: 'Vibrant Visuals: PBR texture sets', text: `${sets.length} *.texture_set.json, ${mer.length} *_mer map(s) (metalness/emissive/roughness). Keys used: ${freq(keys, 8).join(', ') || 'n/a'}. Folders: ${freq(roots, 5).join(', ') || 'n/a'}.` });
    const hit = typical(sets); const t = hit && template(hit.f, 'texture set', label(hit), 900); if (t) templates.push(t);
    tags.add('texture set'); tags.add('mer');
  }
  if (vvItems.some((i) => /(^|\/)textures_list\.json$/.test(i.rel))) architecture.push('Has textures/textures_list.json.');
  architecture.push(`Vibrant Visuals: ${vvItems.length} file(s) across ${uniq(vvItems.map((i) => stripSub(i.rel).split('/')[0]!)).join(', ')}; ${defined.size} identifier(s) defined.`);
  limits.push('PNG/TGA/MER pixel data is not analyzed, only JSON structure and file layout.');
  return true;
}

// ───────────── Java shader pack ─────────────
const JAVA_PROG = /(^|\/)shaders\/(?:(world-?\d+)\/)?([^/]+)\.(vsh|fsh|gsh|csh)$/;
function javaEntry(files: ImportedFile[], root: string, title: string, origin: string | undefined, now: string): KnowledgeEntry {
  const mine = files.filter((f) => f.path.startsWith(root)), rel = (f: ImportedFile) => f.path.slice(root.length);
  const progs = mine.filter((f) => JAVA_PROG.test(rel(f))), architecture: string[] = [], insights: Insight[] = [], templates: Template[] = [], limits: string[] = [], tags = new Set<string>(['java', 'iris', 'optifine', 'glsl', 'shader']);
  const stageOf = (n: string) => /^shadow/.test(n) ? 'shadow' : /^gbuffers_/.test(n) ? 'gbuffers' : /^deferred/.test(n) ? 'deferred' : /^composite/.test(n) ? 'composite' : /^prepare/.test(n) ? 'prepare' : /^final$/.test(n) ? 'final' : /^(?:begin|setup)/.test(n) ? 'begin/setup' : 'other';
  const stages = new Map<string, Set<string>>(), dims = new Set<string>();
  for (const f of progs) { const m = rel(f).match(JAVA_PROG)!; if (m[2]) dims.add(m[2]); const s = stageOf(m[3]!); const set = stages.get(s) ?? new Set<string>(); set.add(m[3]!); stages.set(s, set); }
  const order = ['begin/setup', 'prepare', 'shadow', 'gbuffers', 'deferred', 'composite', 'final', 'other'].filter((s) => stages.has(s));
  architecture.push(`Pipeline stages present (render order): ${order.map((s) => `${s} [${[...stages.get(s)!].sort().slice(0, 8).join(', ')}${stages.get(s)!.size > 8 ? ', …' : ''}]`).join(' → ')}.`);
  architecture.push(`${progs.length} shader file(s) (${progs.filter((f) => /\.vsh$/.test(f.path)).length} vertex, ${progs.filter((f) => /\.fsh$/.test(f.path)).length} fragment, ${progs.filter((f) => /\.gsh$/.test(f.path)).length} geometry, ${progs.filter((f) => /\.csh$/.test(f.path)).length} compute)${dims.size ? `; per-dimension folders ${[...dims].join(', ')}` : ''}.`);
  const src = mine.filter((f) => f.text !== undefined && /\.(?:vsh|fsh|gsh|csh|glsl|inc|h)$/.test(f.path));
  const text = src.map((f) => f.text!).join('\n');
  const incs = new Map<string, number>(); for (const m of text.matchAll(/^\s*#include\s+"([^"]+)"/gm)) incs.set(m[1]!, (incs.get(m[1]!) ?? 0) + 1);
  const libs = mine.filter((f) => /\.(?:glsl|inc|h)$/.test(f.path) || /\/lib\//.test(f.path));
  if (libs.length || incs.size) architecture.push(`Shared code: ${libs.length} library file(s); #include targets ${freq([...incs.keys()], 6).join(', ') || 'none'}.`);
  const versions = freq([...text.matchAll(/^\s*#version\s+([^\r\n]+)/gm)].map((m) => m[1]!.trim()), 3);
  const legacy = /gl_FragData|texture2D\(|\bvarying\b/.test(text), modern = /layout\s*\(\s*location|\bin\s+vec|\bout\s+vec/.test(text);
  insights.push({ topic: 'GLSL profile', text: `#version ${versions.join(', ') || '?'}; ${legacy && !modern ? 'legacy style (varying, gl_FragData, texture2D)' : modern && !legacy ? 'modern style (in/out, layout(location))' : 'mixed legacy and modern syntax'}.` });
  const uni = freq([...text.matchAll(/^\s*uniform\s+(\w+)\s+(\w+)/gm)].map((m) => `${m[1]} ${m[2]}`), 14); if (uni.length) insights.push({ topic: 'Uniforms used', text: uni.join(', ') + '.' });
  const db = uniq([...text.matchAll(/DRAWBUFFERS:(\d+)/g)].map((m) => m[1]!)); if (db.length) insights.push({ topic: 'Buffer layout (DRAWBUFFERS)', text: `Fragment programs write buffers: ${db.slice(0, 8).join(', ')}.` });
  const consts = uniq([...text.matchAll(/^\s*const\s+(?:int|float|bool|vec\d)\s+(\w+)\s*=\s*([^;]+);/gm)].filter((m) => /Format|Resolution|Distance|Clear|MipMap|noiseTextureResolution|sunPathRotation|ambientOcclusionLevel/i.test(m[1]!)).map((m) => `${m[1]}=${clip(m[2]!.trim(), 20)}`)); if (consts.length) insights.push({ topic: 'Engine constants', text: consts.slice(0, 12).join(', ') + '.' });
  const defs = [...text.matchAll(/^\s*#define\s+([A-Z][A-Z0-9_]{2,})\b([^\n]*)/gm)]; const opt = uniq(defs.map((m) => m[1]!));
  if (opt.length) insights.push({ topic: 'User options (#define)', text: `${opt.length} option(s), e.g. ${opt.slice(0, 16).join(', ')}. Slider hints use "// [v1 v2 v3]" comments.` });
  const gl = freq([...text.matchAll(/\b(shadow2D|shadowtex[01]|colortex\d|gbuffer(?:Modelview|Projection)\w*|cameraPosition|frameTimeCounter|sunPosition|mc_Entity|at_tangent)\b/g)].map((m) => m[1]!.replace(/colortex\d/, 'colortexN')), 10); if (gl.length) insights.push({ topic: 'Key engine inputs', text: gl.join(', ') + '.' });
  const props = mine.find((f) => rel(f) === 'shaders/shaders.properties');
  if (props?.text) {
    const keys = freq(props.text.split(/\r?\n/).map((l) => l.trim().match(/^([A-Za-z_]+)(?:[.\w]*)\s*=/)?.[1] ?? '').filter(Boolean), 10);
    insights.push({ topic: 'shaders.properties', text: `Keys: ${keys.join(', ')}.` });
    templates.push({ path: 'shaders/shaders.properties', role: 'shader options menu (configuration, not code)', json: clip(props.text.replace(/\r/g, ''), 1500) });
  }
  limits.push('GLSL source is summarized (structure, stages, uniforms, options). It is not stored as copyable code.');
  for (const w of words(title)) tags.add(w); for (const s of order) tags.add(s);
  return finish({ title, kinds: ['java-shader'], tags, origin, summary: `Java shader pack "${title}" with ${progs.length} programs across ${order.length} pipeline stages and ${opt.length} user options.`, architecture, insights, templates, limits, files: mine, now });
}

// ───────────── World ─────────────
function worldEntry(files: ImportedFile[], root: string, title: string, packTitles: string[], now: string): KnowledgeEntry {
  const mine = files.filter((f) => f.path.startsWith(root)), rel = (f: ImportedFile) => f.path.slice(root.length);
  const architecture: string[] = [], insights: Insight[] = [], limits: string[] = [], tags = new Set<string>(['world', 'mcworld']);
  const lvl = mine.find((f) => rel(f) === 'level.dat' && f.bytes), nbt = lvl?.bytes ? parseLevelDat(lvl.bytes) : undefined;
  const nameFile = mine.find((f) => rel(f) === 'levelname.txt')?.text?.trim();
  const name = String(nbt?.['LevelName'] ?? nameFile ?? title);
  const exp = Object.entries(obj(nbt?.['experiments'])).filter(([k, v]) => v === 1 && !/ever_used|toggled/.test(k)).map(([k]) => k);
  const ver = Array.isArray(nbt?.['lastOpenedWithVersion']) ? (nbt!['lastOpenedWithVersion'] as number[]).slice(0, 3).join('.') : undefined;
  const modes = ['survival', 'creative', 'adventure'];
  if (nbt) insights.push({ topic: 'World settings', text: `Last opened with ${ver ?? '?'}; game mode ${typeof nbt['GameType'] === 'number' ? modes[nbt['GameType']] ?? nbt['GameType'] : '?'}; cheats ${nbt['commandsEnabled'] === 1 ? 'on' : 'off'}; experiments ${exp.join(', ') || 'none'}.` });
  const wb = jsonOfPath(mine, rel, 'world_behavior_packs.json'), wr = jsonOfPath(mine, rel, 'world_resource_packs.json');
  const attached = (Array.isArray(wb) ? wb.length : 0) + (Array.isArray(wr) ? wr.length : 0);
  architecture.push(`World "${name}": ${attached} pack(s) attached (${Array.isArray(wb) ? wb.length : 0} behavior, ${Array.isArray(wr) ? wr.length : 0} resource)${packTitles.length ? `: ${packTitles.slice(0, 6).join(', ')}` : ''}.`);
  const structs = mine.filter((f) => /^structures\/.+\.mcstructure$/.test(rel(f))).length; if (structs) architecture.push(`${structs} saved structure file(s) (.mcstructure).`);
  const db = mine.filter((f) => rel(f).startsWith('db/')).length; if (db) architecture.push(`Terrain and builds are stored in ${db} LevelDB file(s) under db/.`);
  limits.push('Chunk data (terrain, builds, redstone) lives in LevelDB and is not read. Fixa learns the world settings, attached packs and structures only.');
  if (!nbt && lvl) limits.push('level.dat could not be parsed.');
  for (const w of words(name)) tags.add(w); for (const e of exp) tags.add(e.replace(/_/g, ' '));
  return finish({ title: name, kinds: ['world'], tags, summary: `Minecraft world "${name}"${ver ? ` (opened with ${ver})` : ''} with ${attached} attached pack(s)${exp.length ? ` and experiments: ${exp.slice(0, 4).join(', ')}` : ''}.`, architecture, insights, templates: [], limits, files: mine, now });
}
const jsonOfPath = (files: ImportedFile[], rel: (f: ImportedFile) => string, p: string) => { const f = files.find((x) => rel(x) === p); return f ? jsonOf(f) : undefined; };

// ───────────── assembly ─────────────
function finish(a: { title: string; kinds: SourceKind[]; tags: Set<string>; origin?: string | undefined; summary: string; architecture: string[]; insights: Insight[]; templates: Template[]; limits: string[]; files: ImportedFile[]; now: string }): KnowledgeEntry {
  const sig = a.title + a.kinds.join() + a.files.slice(0, 80).map((f) => f.path).join('|') + a.files.length;
  return {
    id: 'ke_' + fnv(sig), title: clip(a.title, 80), kinds: a.kinds, tags: [...a.tags].slice(0, 60), origin: a.origin, summary: clip(a.summary, 320),
    architecture: a.architecture.map((s) => clip(s, 420)), insights: a.insights.map((i) => ({ topic: i.topic, text: clip(i.text, 520) })),
    templates: a.templates.slice(0, 16), limits: a.limits, stats: { files: a.files.length, textFiles: a.files.filter((f) => f.text !== undefined).length, bytes: a.files.reduce((s, f) => s + f.size, 0) }, importedAt: a.now,
  };
}

/**
 * Analyzes everything found in an import. One archive can hold several things (an add-on with a behavior and a
 * resource pack, a world that carries packs, a Java shader), so the result is a list of entries.
 */
export function analyzeImport(files: ImportedFile[], name: string, now = new Date().toISOString()): KnowledgeEntry[] {
  const out: KnowledgeEntry[] = [], base = name.replace(/\.[^.]+$/, '');
  const level = files.find((f) => /(^|\/)level\.dat$/.test(f.path)) ?? files.find((f) => /(^|\/)levelname\.txt$/.test(f.path)) ?? files.find((f) => /(^|\/)db\/CURRENT$/.test(f.path));
  const worldRoot = level ? dirOf(level.path).replace(/db\/$/, '') : undefined;
  const packs = findPacks(files).filter((p) => p.role !== 'OTHER');
  const origin = worldRoot !== undefined ? base : undefined;
  const bp = packs.filter((p) => p.role === 'BP'), rp = packs.filter((p) => p.role === 'RP');
  const groups = packs.length && bp.length <= 1 && rp.length <= 1 ? [packs] : packs.map((p) => [p]);
  const titleOf = (g: Pack[]) => String(obj(g[0]!.manifest.header)['name'] ?? base).replace(/§./g, '').replace(/pack\.name|^\s+|\s+$/g, '') || base;
  const bedrock = groups.map((g) => bedrockEntry(g, titleOf(g), origin, now));
  if (worldRoot !== undefined) out.push(worldEntry(files, worldRoot, base, bedrock.map((b) => b.title), now));
  out.push(...bedrock);
  const jp = files.find((f) => JAVA_PROG.test(f.path));
  if (jp) { const root = jp.path.slice(0, jp.path.search(/shaders\//)); const mc = files.find((f) => f.path === root + 'pack.mcmeta'); const d = jsonOf(mc ?? { path: '', size: 0 })?.pack?.description; out.push(javaEntry(files, root, typeof d === 'string' && d.trim() ? d.replace(/§./g, '').trim() : base, origin, now)); }
  if (!out.length) {
    const scripts = files.filter((f) => /\.(?:m?js|ts)$/.test(f.path) && f.text !== undefined);
    if (scripts.length) {
      const insights: Insight[] = [], architecture: string[] = [], tags = new Set<string>(['bedrock-script']);
      scriptInsights(scripts.map((f) => ({ path: f.path, text: f.text! })), insights, architecture, tags);
      for (const w of words(base)) tags.add(w);
      out.push(finish({ title: base, kinds: ['bedrock-script'], tags, summary: `Script API code "${base}" (${scripts.length} file(s)).`, architecture, insights, templates: [], limits: ['No manifest.json found, so module versions are unknown.'], files: scripts, now }));
    }
  }
  if (!out.length) throw new Error('Fixa found nothing it can learn from in this file (no manifest.json, shaders, scripts or world data).');
  return out;
}
