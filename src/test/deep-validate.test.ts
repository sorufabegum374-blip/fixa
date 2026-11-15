import { describe, expect, it } from 'vitest';
import { deepValidate } from '@/lib/minecraft/deep-validate';

const F = (path: string, content: string | object) => ({ path, content: typeof content === 'string' ? content : JSON.stringify(content) });

describe('deep validation (Bedrock)', () => {
  it('accepts a consistent pack', () => {
    const r = deepValidate([
      F('BP/manifest.json', { dependencies: [{ module_name: '@minecraft/server', version: '1.15.0' }] }),
      F('BP/items/sword.json', { 'minecraft:item': { description: { identifier: 'nova:sword' }, components: { 'minecraft:icon': 'sword' } } }),
      F('BP/recipes/s.json', { 'minecraft:recipe_shaped': { description: { identifier: 'nova:s' }, pattern: ['B', 'S'], key: { B: { item: 'minecraft:blaze_rod' }, S: { item: 'minecraft:stick' } }, result: { item: 'nova:sword' } } }),
      F('RP/textures/item_texture.json', { texture_data: { sword: { textures: 'textures/items/sword' } } }),
      F('BP/scripts/main.js', "import { world } from '@minecraft/server';\nworld.afterEvents.playerJoin.subscribe(() => {});"),
    ], 'addon');
    expect(r.errors).toHaveLength(0);
  });
  it('catches broken references, Molang, recipes and scripts', () => {
    const report = deepValidate([
      F('BP/manifest.json', { dependencies: [] }),
      F('BP/entities/a.json', { 'minecraft:entity': { description: { identifier: 'minecraft:thing' }, components: { 'minecraft:movement': { value: 'math.foo(1)' } } } }),
      F('BP/recipes/r.json', { 'minecraft:recipe_shaped': { description: { identifier: 'n:r' }, pattern: ['AB'], key: { A: { item: 'minecraft:stick' } }, result: { item: 'nova:none' } } }),
      F('RP/entity/b.entity.json', { 'minecraft:client_entity': { description: { identifier: 'nova:b', geometry: { default: 'geometry.missing' } } } }),
      F('BP/scripts/main.js', "import { world } from '@minecraft/server-ui';\nworld.events.x;\nconst a = ;"),
    ], 'addon');
    const e = report.errors.join('\n');
    for (const s of ['must not use the "minecraft:" namespace', 'key has no entry', 'geometry "geometry.missing"', 'has no dependency', 'world.events was removed', 'syntax error']) expect(e).toContain(s);
    expect(report.warnings.join('\n')).toContain('math.foo');
    expect(e).not.toContain('math.foo');
  });
  it('suggests the right name for typos instead of flagging new components', () => {
    const w = deepValidate([F('BP/entities/a.json', { 'minecraft:entity': { description: { identifier: 'nova:a' }, components: { 'minecraft:helth': {}, 'minecraft:brand_new_component': {} } } })], 'behavior').warnings.join('\n');
    expect(w).toContain('did you mean minecraft:health');
    expect(w.includes('brand_new_component')).toBe(false);
  });
});

describe('deep validation (Java)', () => {
  const fsh = '#version 120\n#define BLOOM\nuniform sampler2D colortex0;\nvarying vec2 texcoord;\nstruct L { vec3 d; };\nvoid main(){ L l; l.d = vec3(1.0); gl_FragColor = vec4(texture2D(colortex0, texcoord).rgb * l.d, 1.0); }';
  it('has no false positives on a normal shader', () => {
    const r = deepValidate([F('shaders/final.fsh', fsh), F('shaders/shaders.properties', 'screen=BLOOM'), F('shaders/lang/en_US.lang', 'option.BLOOM=Bloom')], 'java');
    expect(r.errors).toHaveLength(0);
    expect(r.warnings).toHaveLength(0);
  });
  it('flags undeclared identifiers and menu options nobody defines', () => {
    const r = deepValidate([F('shaders/final.fsh', fsh.replace('l.d, 1.0', 'l.d * glow, 1.0')), F('shaders/shaders.properties', 'screen=BLOOM GHOST_OPT\nshadowMapResolution=3000')], 'java');
    expect(r.warnings.join('\n')).toContain('glow');
    expect(r.warnings.join('\n')).toContain('power of two');
    expect(r.errors.join('\n')).toContain('GHOST_OPT');
  });
});
