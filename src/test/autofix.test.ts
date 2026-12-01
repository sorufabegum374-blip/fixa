import { describe, expect, it } from 'vitest';
import { VIBRANT_FILE, fixVibrantCapability, fixVibrantReferences, sanitizeJsonFiles, stripJsonc } from '@/lib/minecraft/autofix';

const F = (path: string, content: string | object) => ({ path, content: typeof content === 'string' ? content : JSON.stringify(content) });

describe('sanitizeJsonFiles', () => {
  it('repairs trailing commas, comments and BOM, but only when the result parses', () => {
    const r = sanitizeJsonFiles([
      F('BP/items/a.json', '{ "a": 1, /* note */ "b": [1, 2,], // tail\n}'),
      F('RP/b.json', '\uFEFF{"ok":true}'),
      F('RP/url.json', '{"u":"https://example.com/x",}'),
      F('RP/broken.json', '{"a": '),
    ]);
    expect(JSON.parse(r.files[0]!.content)).toEqual({ a: 1, b: [1, 2] });
    expect(JSON.parse(r.files[1]!.content)).toEqual({ ok: true });
    expect(JSON.parse(r.files[2]!.content)).toEqual({ u: 'https://example.com/x' });
    expect(r.files[3]!.content).toBe('{"a": ');
    expect(r.fixed).toEqual(['BP/items/a.json', 'RP/url.json']);
  });
  it('leaves valid files and images untouched', () => {
    const ok = F('RP/ok.json', '{"a":1}'), img = { path: 'RP/x.png', content: '{', encoding: 'base64' as const };
    const r = sanitizeJsonFiles([ok, img]);
    expect(r.files[0]).toBe(ok);
    expect(r.files[1]).toBe(img);
    expect(r.fixed).toEqual([]);
  });
});

describe('stripJsonc (string-aware)', () => {
  it('never edits comment-like text inside strings', () => {
    const r = sanitizeJsonFiles([F('BP/x.json', '{"name":"Dragon /* fire */ Boss", "url":"https://a.b/c", "re":"a // b",}')]);
    expect(JSON.parse(r.files[0]!.content)).toEqual({ name: 'Dragon /* fire */ Boss', url: 'https://a.b/c', re: 'a // b' });
    expect(r.fixed).toEqual(['BP/x.json']);
  });
  it('handles escaped quotes, line and block comments and trailing commas', () => {
    const t = '{ // top\n "q": "say \\"hi\\" // not a comment", /* c */ "a": [1, 2, /* x */ ], "o": {"k": 1,},\n}';
    expect(JSON.parse(stripJsonc(t))).toEqual({ q: 'say "hi" // not a comment', a: [1, 2], o: { k: 1 } });
  });
  it('keeps a comma inside a string that is followed by a bracket', () => {
    expect(JSON.parse(stripJsonc('{"s":"a,]","t":[1,],}'))).toEqual({ s: 'a,]', t: [1] });
  });
  it('leaves text with an unterminated block comment unchanged', () => {
    expect(stripJsonc('{"a":1 /* oops')).toBe('{"a":1 /* oops');
  });
});

describe('VIBRANT_FILE', () => {
  it.each(['RP/atmospherics/a.json', 'RP/lighting/global.json', 'RP/local_lighting/x.json', 'RP/cubemaps/sky.json', 'RP/textures/blocks/stone.texture_set.json', 'RP/textures/blocks/stone_mer.png', 'RP/textures/blocks/stone_mer.tga'])('matches %s', (p) => expect(VIBRANT_FILE.test(p)).toBe(true));
  it.each(['RP/fogs/f.json', 'RP/textures/blocks/stone.png', 'RP/manifest.json'])('ignores %s', (p) => expect(VIBRANT_FILE.test(p)).toBe(false));
});

describe('fixVibrantCapability', () => {
  const rp = (caps?: string[]) => F('RP/manifest.json', { header: {}, modules: [{ type: 'resources' }], ...(caps ? { capabilities: caps } : {}) });
  it('adds "pbr" when Vibrant Visuals files are present', () => {
    const r = fixVibrantCapability([rp(), F('RP/atmospherics/atmospherics.json', {})]);
    expect(JSON.parse(r.files[0]!.content).capabilities).toEqual(['pbr']);
    expect(r.fixed).toEqual(['RP/manifest.json']);
  });
  it('keeps existing capabilities and is idempotent', () => {
    const once = fixVibrantCapability([rp(['raytraced']), F('RP/textures/blocks/stone.texture_set.json', {})]);
    expect(JSON.parse(once.files[0]!.content).capabilities).toEqual(['raytraced', 'pbr']);
    expect(fixVibrantCapability(once.files).fixed).toEqual([]);
  });
  it('does nothing without Vibrant Visuals files, and never touches behavior packs', () => {
    expect(fixVibrantCapability([rp(), F('RP/fogs/f.json', {})]).fixed).toEqual([]);
    const bp = F('BP/manifest.json', { header: {}, modules: [{ type: 'data' }] });
    expect(fixVibrantCapability([bp, F('BP/lighting/x.json', {})]).files[0]).toBe(bp);
  });
  it('raises min_engine_version below 1.21.120 (array and string forms) and leaves newer versions alone', () => {
    const mk = (v: unknown) => F('RP/manifest.json', { header: { min_engine_version: v }, modules: [{ type: 'resources' }], capabilities: ['pbr'] });
    const f = F('RP/lighting/global.json', {});
    expect(JSON.parse(fixVibrantCapability([mk([1, 21, 90]), f]).files[0]!.content).header.min_engine_version).toEqual([1, 21, 120]);
    expect(JSON.parse(fixVibrantCapability([mk('1.20.0'), f]).files[0]!.content).header.min_engine_version).toBe('1.21.120');
    expect(fixVibrantCapability([mk([1, 21, 130]), f]).fixed).toEqual([]);
    expect(fixVibrantCapability([mk([26, 0, 0]), f]).fixed).toEqual([]);
  });
  it('detects a pack that only ships *_mer maps or cubemaps', () => {
    expect(fixVibrantCapability([rp(), { path: 'RP/textures/blocks/iron_mer.png', content: 'x', encoding: 'base64' as const }]).fixed).toEqual(['RP/manifest.json']);
    expect(fixVibrantCapability([rp(), F('RP/cubemaps/sky.json', {})]).fixed).toEqual(['RP/manifest.json']);
  });
});

describe('fixVibrantReferences', () => {
  const def = (path: string, key: string, id: string) => F(path, { format_version: '1.21.70', [key]: { description: { identifier: id } } });
  const biome = (id: string, comps: object) => F(`RP/biomes/${id}.client_biome.json`, { format_version: '1.21.70', 'minecraft:client_biome': { description: { identifier: id }, components: comps } });
  const files = () => [
    def('RP/lighting/global.json', 'minecraft:lighting_settings', 'nova:global_lighting'), def('RP/lighting/end.json', 'minecraft:lighting_settings', 'nova:end_lighting'),
    def('RP/color_grading/global.json', 'minecraft:color_grading_settings', 'nova:global_color_grading'),
    def('RP/atmospherics/atmospherics.json', 'minecraft:atmosphere_settings', 'nova:default_atmospherics'), def('RP/atmospherics/end.json', 'minecraft:atmosphere_settings', 'nova:end_atmosphere'),
    biome('ocean', { 'minecraft:lighting_identifier': { lighting_identifier: 'nova:default_lighting' }, 'minecraft:color_grading_identifier': { color_grading_identifier: 'nova:default_color_grading' } }),
    biome('the_end', { 'minecraft:atmosphere_identifier': { atmosphere_identifier: 'nova:end_atmospherics' }, 'minecraft:lighting_identifier': { lighting_identifier: 'nova:end_lighting' } }),
  ];
  it('repairs default/global and plural/singular name mismatches (the Nova Realistic Water pack)', () => {
    const r = fixVibrantReferences(files());
    const ocean = JSON.parse(r.files.find((f) => f.path.includes('ocean'))!.content)['minecraft:client_biome'].components;
    expect(ocean['minecraft:lighting_identifier'].lighting_identifier).toBe('nova:global_lighting');
    expect(ocean['minecraft:color_grading_identifier'].color_grading_identifier).toBe('nova:global_color_grading');
    const end = JSON.parse(r.files.find((f) => f.path.includes('the_end'))!.content)['minecraft:client_biome'].components;
    expect(end['minecraft:atmosphere_identifier'].atmosphere_identifier).toBe('nova:end_atmosphere');
    expect(r.fixed).toHaveLength(2);
  });
  it('leaves correct, vanilla and ambiguous references alone', () => {
    const f = [...files(), biome('plains', { 'minecraft:lighting_identifier': { lighting_identifier: 'minecraft:overworld' } }), biome('desert', { 'minecraft:lighting_identifier': { lighting_identifier: 'nova:mystery' } })];
    const r = fixVibrantReferences(f);
    expect(JSON.parse(r.files.find((x) => x.path.includes('plains'))!.content)['minecraft:client_biome'].components['minecraft:lighting_identifier'].lighting_identifier).toBe('minecraft:overworld');
    expect(JSON.parse(r.files.find((x) => x.path.includes('desert'))!.content)['minecraft:client_biome'].components['minecraft:lighting_identifier'].lighting_identifier).toBe('nova:mystery');
    expect(fixVibrantReferences(r.files).fixed).toEqual([]);
  });
  it('is part of fixVibrantCapability', () => {
    expect(fixVibrantCapability([F('RP/manifest.json', { header: { min_engine_version: [1, 26, 62] }, modules: [{ type: 'resources' }], capabilities: ['pbr'] }), ...files()]).fixed).toHaveLength(2);
  });
});

