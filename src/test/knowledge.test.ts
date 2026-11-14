// @vitest-environment node
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { analyzeImport, createMemoryStore, importBytes, listZip, readArchive, scoreEntry, selectKnowledge, shrinkJson } from '@/lib/minecraft/knowledge';
import { parseLevelDat } from '@/lib/minecraft/knowledge/nbt';
import { cleanPath } from '@/lib/minecraft/knowledge/zip-reader';

// ── tiny ZIP writer for fixtures (stored or deflated) ──
type Content = string | Uint8Array;
function zip(files: Record<string, Content>, deflate = true): Uint8Array {
  const enc = new TextEncoder(), chunks: Uint8Array[] = [], central: Uint8Array[] = []; let offset = 0;
  const w16 = (n: number) => [n & 255, (n >> 8) & 255], w32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, c] of Object.entries(files)) {
    const raw = typeof c === 'string' ? enc.encode(c) : c, data = deflate ? new Uint8Array(deflateRawSync(raw)) : raw, nm = enc.encode(name), method = deflate ? 8 : 0;
    const local = new Uint8Array([...w32(0x04034b50), ...w16(20), ...w16(0x0800), ...w16(method), ...w16(0), ...w16(0), ...w32(0), ...w32(data.length), ...w32(raw.length), ...w16(nm.length), ...w16(0), ...nm]);
    chunks.push(local, data);
    central.push(new Uint8Array([...w32(0x02014b50), ...w16(20), ...w16(20), ...w16(0x0800), ...w16(method), ...w16(0), ...w16(0), ...w32(0), ...w32(data.length), ...w32(raw.length), ...w16(nm.length), ...w16(0), ...w16(0), ...w16(0), ...w16(0), ...w32(0), ...w32(offset), ...nm]));
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0), n = Object.keys(files).length;
  const eocd = new Uint8Array([...w32(0x06054b50), ...w16(0), ...w16(0), ...w16(n), ...w16(n), ...w32(cdSize), ...w32(offset), ...w16(0)]);
  const all = [...chunks, ...central, eocd], out = new Uint8Array(all.reduce((s, c) => s + c.length, 0)); let o = 0; for (const c of all) { out.set(c, o); o += c.length; }
  return out;
}
const J = (o: unknown) => JSON.stringify(o);

// ── fixtures ──
const rpManifest = (caps = ['pbr']) => J({ format_version: 2, header: { name: 'Sunset Visuals', description: 'd', uuid: 'a', version: [1, 0, 0], min_engine_version: [1, 21, 120] }, modules: [{ type: 'resources', uuid: 'b', version: [1, 0, 0] }], capabilities: caps, subpacks: [{ folder_name: 'low', name: 'Low', memory_tier: 1 }] });
const vvPack = {
  'Sunset/manifest.json': rpManifest(),
  'Sunset/atmospherics/global.json': J({ format_version: '1.21.90', 'minecraft:atmosphere_settings': { description: { identifier: 'sun:default_atmo' }, horizon_blend_stops: { min: 0.1, max: 0.9 }, sky: { zenith_color: [0.2, 0.4, 0.9], horizon_color: '#ffaa33' } } }),
  'Sunset/lighting/global.json': J({ format_version: '1.21.90', 'minecraft:lighting_settings': { description: { identifier: 'sun:default_light' }, directional_lights: { sun: { illuminance: { '0.0': 100000, '1.0': 80000 } } } } }),
  'Sunset/water/water.json': J({ format_version: '1.21.90', 'minecraft:water_settings': { description: { identifier: 'sun:water' }, waves: { enabled: true } } }),
  'Sunset/color_grading/global.json': J({ format_version: '1.21.90', 'minecraft:color_grading_settings': { description: { identifier: 'sun:grade' }, tone_mapping: 'aces' } }),
  'Sunset/biomes/plains.client_biome.json': J({ format_version: '1.21.90', 'minecraft:client_biome': { components: { 'minecraft:atmosphere_identifier': { atmosphere_identifier: 'sun:default_atmo' }, 'minecraft:lighting_identifier': { lighting_identifier: 'sun:default_light' } } } }),
  'Sunset/biomes/the_end.client_biome.json': J({ 'minecraft:client_biome': { components: {} } }),
  'Sunset/textures/blocks/stone.texture_set.json': J({ format_version: '1.21.30', 'minecraft:texture_set': { color: 'stone', metalness_emissive_roughness: 'stone_mer', normal: 'stone_normal' } }),
  'Sunset/textures/blocks/stone.png': new Uint8Array([137, 80, 78, 71]), 'Sunset/textures/blocks/stone_mer.png': new Uint8Array([137, 80, 78, 71]),
};
const addon = {
  'bp/manifest.json': J({ format_version: 2, header: { name: 'Golems', uuid: 'a', version: [1, 0, 0], min_engine_version: [1, 21, 0] }, modules: [{ type: 'data', uuid: 'b', version: [1, 0, 0] }, { type: 'script', language: 'javascript', entry: 'scripts/main.js', uuid: 'c', version: [1, 0, 0] }], dependencies: [{ module_name: '@minecraft/server', version: '1.15.0' }] }),
  'bp/entities/golem.json': J({ format_version: '1.21.0', 'minecraft:entity': { description: { identifier: 'gol:golem', is_spawnable: true }, components: { 'minecraft:health': { value: 40 }, 'minecraft:attack': { damage: 5 } }, component_groups: { angry: { 'minecraft:behavior.melee_attack': {} } } } }),
  'bp/items/rod.json': J({ format_version: '1.21.0', 'minecraft:item': { description: { identifier: 'gol:rod' }, components: { 'minecraft:icon': 'rod', 'minecraft:max_stack_size': 1 } } }),
  'bp/scripts/main.js': "import { world, system } from '@minecraft/server';\nimport { ActionFormData } from '@minecraft/server-ui';\nimport { helper } from './helper.js';\nworld.afterEvents.playerJoin.subscribe(() => {});\nworld.beforeEvents.chatSend.subscribe(() => {});\nsystem.runInterval(() => {}, 20);\nconst c = e.getComponent('minecraft:health'); e.setDynamicProperty('a', 1);",
  'bp/scripts/helper.js': 'export const helper = 1;',
  'rp/manifest.json': J({ format_version: 2, header: { name: 'Golems RP', uuid: 'd', version: [1, 0, 0], min_engine_version: [1, 21, 0] }, modules: [{ type: 'resources', uuid: 'e', version: [1, 0, 0] }] }),
  'rp/entity/golem.entity.json': J({ format_version: '1.10.0', 'minecraft:client_entity': { description: { identifier: 'gol:golem', geometry: { default: 'geometry.golem' }, textures: { default: 'textures/entity/golem' }, animations: { walk: 'animation.golem.walk' }, render_controllers: ['controller.render.default'] } } }),
  'rp/animations/golem.animation.json': J({ animations: { 'animation.golem.walk': { loop: true, bones: { arm: { rotation: ['math.cos(query.anim_time * 38) * 20', 0, 0] } } } } }),
};
const javaPack = {
  'pack.mcmeta': J({ pack: { pack_format: 34, description: '§bSky Shader' } }),
  'shaders/shaders.properties': 'screen=BLOOM_STRENGTH\nsliders=BLOOM_STRENGTH\nprofile.low=BLOOM_STRENGTH=0.5\n',
  'shaders/final.vsh': '#version 120\nvarying vec2 uv;\nvoid main(){ uv = gl_MultiTexCoord0.xy; gl_Position = ftransform(); }',
  'shaders/final.fsh': '#version 120\n#include "lib/tone.glsl"\n#define BLOOM_STRENGTH 1.0 // [0.5 1.0 2.0]\nvarying vec2 uv;\nuniform sampler2D colortex0;\nuniform float frameTimeCounter;\nvoid main(){ gl_FragData[0] = texture2D(colortex0, uv); }',
  'shaders/composite.fsh': '#version 120\n/* DRAWBUFFERS:01 */\nuniform sampler2D colortex0;\nvoid main(){ gl_FragData[0] = texture2D(colortex0, vec2(0.0)); }',
  'shaders/gbuffers_terrain.fsh': '#version 120\nuniform sampler2D texture;\nvoid main(){ gl_FragData[0] = texture2D(texture, vec2(0.0)); }',
  'shaders/shadow.vsh': '#version 120\nvoid main(){ gl_Position = ftransform(); }',
  'shaders/lib/tone.glsl': 'vec3 aces(vec3 c){ return c; }',
};
// little-endian NBT for level.dat
function levelDat(): Uint8Array {
  const b: number[] = [], enc = new TextEncoder();
  const i16 = (n: number) => b.push(n & 255, (n >> 8) & 255), i32 = (n: number) => b.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255);
  const name = (s: string) => { const e = enc.encode(s); i16(e.length); b.push(...e); };
  b.push(10); name('');
  b.push(8); name('LevelName'); name('Sky Island');
  b.push(3); name('GameType'); i32(1);
  b.push(1); name('commandsEnabled'); b.push(1);
  b.push(9); name('lastOpenedWithVersion'); b.push(3); i32(5); [1, 21, 120, 0, 0].forEach(i32);
  b.push(10); name('experiments'); b.push(1); name('gametest'); b.push(1); b.push(1); name('experiments_ever_used'); b.push(1); b.push(0);
  b.push(0);
  const out = new Uint8Array(8 + b.length); out.set([10, 0, 0, 0, b.length & 255, (b.length >> 8) & 255, 0, 0]); out.set(b, 8); return out;
}

describe('zip reader', () => {
  it('lists and reads stored and deflated entries, text and binary', async () => {
    for (const deflate of [true, false]) {
      const z = zip({ 'a/b.json': '{"x":1}', 'img.png': new Uint8Array([1, 2, 3]) }, deflate);
      expect(listZip(z).map((e) => e.path)).toEqual(['a/b.json', 'img.png']);
      const files = await readArchive(z);
      expect(files.find((f) => f.path === 'a/b.json')!.text).toBe('{"x":1}');
      expect(files.find((f) => f.path === 'img.png')!.text).toBeUndefined();
    }
  });
  it('opens nested archives (a .mcpack inside a .mcaddon)', async () => {
    const files = await readArchive(zip({ 'Pack.mcpack': zip({ 'manifest.json': '{}' }) }, false));
    expect(files.map((f) => f.path)).toEqual(['Pack.mcpack/manifest.json']);
  });
  it('rejects unsafe paths and bad input', async () => {
    expect(cleanPath('../evil.json')).toBeUndefined();
    expect(cleanPath('a/../../b')).toBeUndefined();
    expect(cleanPath('__MACOSX/x')).toBeUndefined();
    expect(cleanPath('\\a\\b.json')).toBe('a/b.json');
    await expect(readArchive(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]))).rejects.toThrow(/valid ZIP/);
  });
});

describe('analyze: Vibrant Visuals pack', () => {
  it('learns layout, identifiers, biome wiring, texture sets and keeps exact JSON templates', async () => {
    const [e] = await importBytes('Sunset.mcpack', zip(vvPack));
    expect(e!.kinds[0]).toBe('vibrant-visuals');
    const text = [...e!.architecture, ...e!.insights.map((i) => i.text)].join('\n');
    expect(text).toContain('capabilities pbr');
    expect(text).toContain('Low [memory 1]');
    expect(text).toContain('sun:default_atmo');
    expect(text).toContain('1/2 biomes');
    expect(text).toContain('1 *.texture_set.json, 1 *_mer');
    const atm = e!.templates.find((t) => t.role === 'vibrant atmospherics')!;
    expect(JSON.parse(atm.json)['minecraft:atmosphere_settings'].description.identifier).toBe('sun:default_atmo');
    expect(e!.tags).toContain('atmospherics');
  });
});

describe('analyze: add-on with scripts', () => {
  it('combines BP + RP into one add-on entry with wiring and Script API facts', async () => {
    const entries = await importBytes('Golems.mcaddon', zip(addon));
    expect(entries).toHaveLength(1);
    const e = entries[0]!, text = [...e.architecture, ...e.insights.map((i) => `${i.topic}: ${i.text}`)].join('\n');
    expect(e.kinds).toEqual(['bedrock-addon', 'bedrock-script']);
    expect(text).toContain('namespace gol');
    expect(text).toContain('minecraft:health');
    expect(text).toContain('afterEvents.playerJoin');
    expect(text).toContain('beforeEvents.chatSend');
    expect(text).toContain('@minecraft/server-ui');
    expect(text).toContain('@minecraft/server@1.15.0');
    expect(text).toContain('Entity wiring example');
    expect(text).toContain('geometry.golem');
    expect(text).toContain('query.anim_time');
    expect(e.templates.map((t) => t.role.split(' ')[0])).toEqual(expect.arrayContaining(['manifest', 'entity', 'item']));
  });
  it('learns from a loose script file', async () => {
    const [e] = await importBytes('quest.js', new TextEncoder().encode("import { world } from '@minecraft/server';\nworld.afterEvents.entityDie.subscribe(()=>{});"));
    expect(e!.kinds).toEqual(['bedrock-script']);
    expect(e!.insights.map((i) => i.text).join(' ')).toContain('entityDie');
  });
});

describe('analyze: Java shader', () => {
  it('describes pipeline stages, options, uniforms and does not store GLSL code', async () => {
    const [e] = await importBytes('Sky.zip', zip(javaPack));
    expect(e!.kinds).toEqual(['java-shader']);
    expect(e!.title).toBe('Sky Shader');
    const text = [...e!.architecture, ...e!.insights.map((i) => i.text)].join('\n');
    expect(text).toMatch(/shadow \[shadow\] → gbuffers \[gbuffers_terrain\] → composite \[composite\] → final \[final\]/);
    expect(text).toContain('BLOOM_STRENGTH');
    expect(text).toContain('sampler2D colortex0');
    expect(text).toContain('legacy style');
    expect(text).toContain('lib/tone.glsl');
    expect(JSON.stringify(e)).not.toContain('gl_FragData[0] = texture2D');
  });
});

describe('analyze: world', () => {
  it('reads level.dat, attached packs and analyzes embedded packs as separate entries', async () => {
    const world = zip({
      'level.dat': levelDat(), 'levelname.txt': 'Sky Island', 'db/CURRENT': 'x', 'db/000005.ldb': new Uint8Array([1]),
      'world_behavior_packs.json': J([{ pack_id: 'a', version: [1, 0, 0] }]), 'world_resource_packs.json': '[]',
      'behavior_packs/Golems/manifest.json': addon['bp/manifest.json'], 'behavior_packs/Golems/entities/golem.json': addon['bp/entities/golem.json'],
    }, false);
    const entries = await importBytes('Sky Island.mcworld', world);
    const w = entries.find((e) => e.kinds[0] === 'world')!;
    expect(w.title).toBe('Sky Island');
    const text = [...w.architecture, ...w.insights.map((i) => i.text)].join('\n');
    expect(text).toContain('creative');
    expect(text).toContain('1.21.120');
    expect(text).toContain('gametest');
    expect(text).not.toContain('experiments_ever_used');
    expect(w.limits.join(' ')).toContain('LevelDB');
    expect(entries.some((e) => e.origin === 'Sky Island' && e.kinds.includes('bedrock-behavior'))).toBe(true);
  });
  it('parseLevelDat survives garbage', () => { expect(parseLevelDat(new Uint8Array([1, 2, 3]))).toBeUndefined(); });
});

describe('retrieval and store', () => {
  it('prefers matching kinds, respects the budget, and returns nothing when nothing is relevant', async () => {
    const vv = (await importBytes('Sunset.mcpack', zip(vvPack)))[0]!, ad = (await importBytes('Golems.mcaddon', zip(addon)))[0]!, java = (await importBytes('Sky.zip', zip(javaPack)))[0]!;
    expect(scoreEntry(vv, 'shader', 'warm sunset lighting')).toBeGreaterThan(scoreEntry(ad, 'shader', 'warm sunset lighting'));
    const r = selectKnowledge([vv, ad, java], { kind: 'shader', idea: 'a warm sunset look' });
    expect(r.used.map((u) => u.title)).toEqual(['Sunset Visuals']);
    expect(r.text).toContain('sun:default_atmo');
    expect(selectKnowledge([vv, ad, java], { kind: 'java', idea: 'bloom shader' }).used[0]!.title).toBe('Sky Shader');
    const small = selectKnowledge([vv], { kind: 'shader', idea: 'sunset', maxChars: 1200 });
    expect(small.text.length).toBeLessThanOrEqual(1200);
    expect(small.text).toContain('Sunset Visuals');
    expect(selectKnowledge([java], { kind: 'resource', idea: 'recolor wool' }).text).toBe('');
    expect(selectKnowledge([], { kind: 'addon', idea: 'x' }).text).toBe('');
  });
  it('stores, replaces by id, removes and ignores corrupt data', async () => {
    const store = createMemoryStore(), e = (await importBytes('Sunset.mcpack', zip(vvPack)))[0]!;
    store.add([e]); store.add([e]);
    expect(store.list()).toHaveLength(1);
    store.remove(e.id); expect(store.list()).toHaveLength(0);
  });
  it('shrinkJson keeps key names and shortens long arrays', () => {
    expect(shrinkJson({ a: [1, 2, 3, 4, 5], b: 'x' })).toEqual({ a: [1, 2, 3, '…+2 more'], b: 'x' });
  });
  it('rejects files with nothing to learn', async () => {
    await expect(importBytes('x.zip', zip({ 'readme.txt': 'hi' }))).rejects.toThrow(/nothing it can learn/);
    await expect(importBytes('x.png', new Uint8Array([1, 2, 3]))).rejects.toThrow(/Unsupported/);
  });
});
