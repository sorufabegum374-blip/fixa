import { describe, expect, it } from 'vitest';
import { VV_FORMAT_GUIDE, vvGuideFor } from '@/lib/minecraft/vv-format-guide';
import { deepValidate } from '@/lib/minecraft/deep-validate';
import { filesPrompt, planPrompt, type Plan } from '@/lib/minecraft/pipeline';

describe('Vibrant Visuals format guide', () => {
  it('only selects the sections for the files being written', () => {
    expect(vvGuideFor(['README.md'])).toBe('');
    const g = vvGuideFor(['RP/water/water.json']);
    expect(g).toContain('particle_concentrations');
    expect(g).not.toContain('sky_zenith_color');
    expect(vvGuideFor(['biomes/ocean.client_biome.json'])).toContain('atmosphere_identifier');
  });
  it('tells the AI the real key names and bans texture sets and invented keys', () => {
    for (const k of ['illuminance', 'pbr_fallback_settings', 'particle_concentrations', 'sky_zenith_color', 'tone_mapping']) expect(VV_FORMAT_GUIDE).toContain(k);
    expect(VV_FORMAT_GUIDE).toContain('NEVER invent keys');
    expect(VV_FORMAT_GUIDE).toContain('Do NOT create *.texture_set.json');
  });
  it('a pack written exactly as the guide says has no unknown-key warnings', () => {
    const F = (path: string, o: object) => ({ path, content: JSON.stringify(o) });
    const files = [
      F('RP/manifest.json', { header: { min_engine_version: [1, 21, 120] }, modules: [{ type: 'resources' }], capabilities: ['pbr'] }),
      F('RP/atmospherics/a.json', { format_version: '1.21.40', 'minecraft:atmosphere_settings': { description: { identifier: 'n:a' }, sky_zenith_color: { '0.0': [72, 44, 70] }, sky_horizon_color: { '0.0': [130, 88, 112] }, rayleigh_strength: { '0.0': 20 }, sun_mie_strength: { '0.0': 0 }, moon_mie_strength: { '0.0': 0 }, sun_glare_shape: { '0.0': 0 }, horizon_blend_stops: { min: { '0.0': 0.25 }, start: { '0.0': 0.55 }, mie_start: { '0.0': 0.65 }, max: { '0.0': 0.4 } } } }),
      F('RP/lighting/l.json', { format_version: '1.21.70', 'minecraft:lighting_settings': { description: { identifier: 'n:l' }, directional_lights: { sun: { illuminance: { '0.0': 120 }, color: [255, 155, 95] }, moon: { illuminance: { '0.0': 70 }, color: [200, 210, 255] } }, ambient: { illuminance: 1.3, color: [175, 120, 85] }, sky: { intensity: 0.75 } } }),
      F('RP/water/water.json', { format_version: '1.21.80', 'minecraft:water_settings': { description: { identifier: 'n:w' }, particle_concentrations: { suspended_sediment: 0.5, chlorophyll: 1, cdom: 0.9 }, caustics: { enabled: true, frame_length: 0.04, scale: 0.4, power: 4 }, waves: { enabled: true, depth: 1.1, shape: 5.5, pull: 0.65, frequency: 0.28, frequency_scaling: 0.62, mix: 0.38, octaves: 14, speed: 2.2, direction_increment: 43, speed_scaling: 0.45 } } }),
      F('RP/pbr/global.json', { format_version: '1.21.40', 'minecraft:pbr_fallback_settings': { blocks: { global_metalness_emissive_roughness_subsurface: [5, 0, 245, 0] }, actors: { global_metalness_emissive_roughness_subsurface: [0, 0, 235, 30] } } }),
      F('RP/biomes/ocean.client_biome.json', { format_version: '1.21.70', 'minecraft:client_biome': { description: { identifier: 'ocean' }, components: { 'minecraft:atmosphere_identifier': { atmosphere_identifier: 'n:a' }, 'minecraft:lighting_identifier': { lighting_identifier: 'n:l' }, 'minecraft:water_appearance': { surface_color: '#1AA5B8' }, 'minecraft:sky_color': { sky_color: '#6F86D8' } } } }),
    ];
    const r = deepValidate(files, 'shader');
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
});

// Verify the guide reaches the actual planning and file-writing stages.
describe('Vibrant Visuals pipeline integration', () => {
  it('passes the full format guide to shader planning without requesting texture-set files', () => {
    const prompt = planPrompt('shader', 'Imported reference');
    expect(prompt).toContain(VV_FORMAT_GUIDE);
    expect(prompt).toContain('Imported reference');
    expect(prompt).not.toContain('textures/*.texture_set.json)');
    expect(prompt).not.toContain('water and texture_set files');
  });
  it('passes only relevant formats to file writing while retaining imported knowledge', () => {
    const plan: Plan = { name: 'Test', summary: 'Water', contract: 'test:water', files: [{ path: 'RP/water/water.json', purpose: 'Water' }] };
    const prompt = filesPrompt(plan, ['RP/water/water.json'], 'Imported reference');
    expect(prompt).toContain(vvGuideFor(['RP/water/water.json']));
    expect(prompt).toContain('Imported reference');
    expect(prompt).not.toContain('sky_zenith_color');
    expect(filesPrompt(plan, ['README.md'])).not.toContain(VV_FORMAT_GUIDE);
  });
});
