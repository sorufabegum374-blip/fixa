import { describe, expect, it } from 'vitest';
import { deepValidate } from '@/lib/minecraft/deep-validate';

const F = (path: string, content: string | object) => ({ path, content: typeof content === 'string' ? content : JSON.stringify(content) });
const manifest = (caps: string[] | undefined, mev: number[]) => F('RP/manifest.json', { header: { min_engine_version: mev }, modules: [{ type: 'resources' }], ...(caps ? { capabilities: caps } : {}) });
const atmos = F('RP/atmospherics/atmospherics.json', { format_version: '1.21.120', 'minecraft:atmosphere_settings': { description: { identifier: 'nova:default_atmospherics' } } });

describe('deep validation (Vibrant Visuals)', () => {
  it('accepts a consistent Vibrant Visuals pack', () => {
    const r = deepValidate([manifest(['pbr'], [1, 21, 120]), atmos, F('RP/biomes/hell.client_biome.json', { 'minecraft:client_biome': { components: { 'minecraft:atmosphere_identifier': { atmosphere_identifier: 'nova:default_atmospherics' } } } })], 'shader');
    expect(r.errors).toHaveLength(0);
    expect(r.warnings).toHaveLength(0);
  });
  it('errors when the pbr capability is missing', () => {
    expect(deepValidate([manifest(undefined, [1, 21, 120]), atmos], 'shader').errors.join('\n')).toContain('no "pbr" capability');
  });
  it('errors when pbr is declared with min_engine_version older than 1.21.120 (CHKMANIF134), not for newer numbering', () => {
    expect(deepValidate([manifest(['pbr'], [1, 21, 90]), atmos], 'shader').errors.join('\n')).toContain('1.21.120 or higher');
    expect(deepValidate([manifest(['pbr'], [26, 60, 0]), atmos], 'shader').errors.join('\n')).not.toContain('1.21.120');
  });
  it('accepts the raytraced capability (it also activates Vibrant Visuals) but suggests adding pbr', () => {
    const r = deepValidate([manifest(['raytraced'], [1, 21, 90]), atmos], 'shader');
    expect(r.errors).toHaveLength(0);
    expect(r.warnings.join('\n')).toContain('raytraced');
  });
  it('treats *_mer maps, cubemaps and local_lighting as Vibrant Visuals files', () => {
    const mer = { path: 'RP/textures/blocks/iron_mer.png', content: 'x', encoding: 'base64' as const };
    expect(deepValidate([manifest(undefined, [1, 21, 120]), mer], 'shader').errors.join('\n')).toContain('no "pbr" capability');
    expect(deepValidate([manifest(undefined, [1, 21, 120]), F('RP/cubemaps/sky.json', {})], 'shader').errors.join('\n')).toContain('no "pbr" capability');
    expect(deepValidate([manifest(undefined, [1, 21, 120]), F('RP/local_lighting/a.json', {})], 'shader').errors.join('\n')).toContain('no "pbr" capability');
  });
  it('warns about biome references to identifiers that are not defined', () => {
    const w = deepValidate([manifest(['pbr'], [1, 21, 120]), atmos, F('RP/biomes/x.client_biome.json', { 'minecraft:client_biome': { components: { 'minecraft:lighting_identifier': { lighting_identifier: 'nova:missing_light' } } } })], 'shader').warnings.join('\n');
    expect(w).toContain('nova:missing_light');
  });
  it('stays quiet about references when the pack defines no identifiers (unknown layout)', () => {
    const w = deepValidate([manifest(['pbr'], [1, 21, 120]), F('RP/lighting/global.json', {}), F('RP/biomes/x.client_biome.json', { components: { lighting_identifier: 'a:b' } })], 'shader').warnings.join('\n');
    expect(w).not.toContain('not defined');
  });
  it('warns about texture sets that point at missing textures', () => {
    const files = [manifest(['pbr'], [1, 21, 120]), F('RP/textures/blocks/stone.texture_set.json', { 'minecraft:texture_set': { color: 'stone', normal: 'stone_normal' } }), { path: 'RP/textures/blocks/stone.png', content: 'x', encoding: 'base64' as const }];
    const w = deepValidate(files, 'shader').warnings.join('\n');
    expect(w).toContain('normal texture "stone_normal"');
    expect(w).not.toContain('color texture');
  });
  it('does not flag a client entity that overrides a vanilla identifier or uses newer Molang easing (tested real pack)', () => {
    const player = F('RP/entity/player.entity.json', { format_version: '1.10.0', 'minecraft:client_entity': { description: { identifier: 'minecraft:player', geometry: { default: 'geometry.humanoid.custom' }, animations: { root: 'controller.animation.player.root', pose: 'animation.humanoid.base_pose' }, render_controllers: ['controller.render.player.third_person'], scripts: { animate: ['math.ease_in_out_sine(v.t) + math.inverse_lerp(0, 1, q.anim_time)', 'query.is_gliding'] } } } });
    const r = deepValidate([player], 'resource');
    expect(r.errors).toEqual([]);
    expect(r.warnings.join('\n')).not.toContain('no matching server entity');
  });
  it('still errors for a custom entity that references a geometry that does not exist', () => {
    const e = F('RP/entity/pet.entity.json', { format_version: '1.10.0', 'minecraft:client_entity': { description: { identifier: 'my:pet', geometry: { default: 'geometry.pet' }, textures: { default: 'textures/entity/pet' } } } });
    expect(deepValidate([e], 'resource').errors.join('\n')).toContain('geometry "geometry.pet"');
  });
  it('warns about invented keys (water.shallow_color, lighting intensity, pbr_settings) that the game ignores', () => {
    const water = F('RP/water/water.json', { format_version: '1.21.80', 'minecraft:water_settings': { description: { identifier: 'nova:w' }, shallow_color: [0, 1, 1], waves: { enabled: true, speed: 2 } } });
    const light = F('RP/lighting/global.json', { format_version: '1.21.70', 'minecraft:lighting_settings': { description: { identifier: 'nova:l' }, directional_lights: { sun: { illuminance: { '0.0': 120 }, color: [255, 155, 95] } }, ambient: { illuminance: 1.3, color: [1, 2, 3] } } });
    const pbr = F('RP/pbr/global.json', { format_version: '1.21.40', 'minecraft:pbr_settings': { blocks: {} } });
    const r = deepValidate([manifest(['pbr'], [1, 21, 120]), water, light, pbr], 'shader');
    const text = r.warnings.join('\n');
    expect(text).toContain('water/water.json');
    expect(text).toContain('shallow_color');
    expect(text).not.toContain('lighting/global.json');
    expect(text).toContain('pbr/global.json');
    expect(r.errors).toEqual([]);
  });
});
