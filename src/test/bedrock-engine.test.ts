import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { finalizePack } from '@/lib/minecraft/pack';
import { compatibilityNotes, profile } from '@/lib/minecraft/registry';
import { addMissingTextures, pinScriptVersions, validatePack } from '@/lib/minecraft/validate';
import { buildArchive, readArchive } from '@/lib/minecraft/archive';

const bp = { path: 'BP/manifest.json', content: JSON.stringify({ modules: [{ type: 'script', entry: 'scripts/main.js' }], dependencies: [{ module_name: '@minecraft/server', version: '9.9.9' }, { module_name: 'evil-pkg', version: '1' }] }) };
const rp = { path: 'RP/manifest.json', content: JSON.stringify({ modules: [{ type: 'resources' }] }) };

describe('version registry', () => {
  it('uses Script API 1.11.0 before 1.21.90 and 2.0.0 from 1.21.90', () => {
    expect(profile([1, 21, 50]).script['@minecraft/server']).toBe('1.11.0');
    expect(profile([1, 21, 90]).script['@minecraft/server']).toBe('2.0.0');
  });
  it('warns that Vibrant Visuals needs 1.21.90+ and that 1.20 is unsupported', () => {
    expect(compatibilityNotes([1, 21, 0], 'shader').join(' ')).toMatch(/1\.21\.90/);
    expect(compatibilityNotes([1, 20, 0], 'addon').join(' ')).toMatch(/older than the supported minimum/);
  });
});

describe('validation engine', () => {
  it('pins script dependencies to registry versions and drops unknown modules', () => {
    const files = finalizePack([bp, { path: 'BP/scripts/main.js', content: '' }], [1, 21, 0]).files;
    pinScriptVersions(files, [1, 21, 0]);
    expect(JSON.parse(files[0]!.content).dependencies).toEqual([{ module_name: '@minecraft/server', version: '1.11.0' }]);
  });
  it('flags a missing script entry and .material.bin shaders', () => {
    const files = finalizePack([bp], [1, 21, 0]).files;
    files.push({ path: 'RP/materials/x.material.bin', content: '' });
    const r = validatePack(files, [1, 21, 0]);
    expect(r.errors.some((e) => e.includes('script entry'))).toBe(true);
    expect(r.errors.some((e) => e.includes('material'))).toBe(true);
  });
  it('flags duplicate UUIDs in uploaded packs', () => {
    const m = JSON.stringify({ header: { uuid: '11111111-1111-4111-8111-111111111111', min_engine_version: [1, 21, 0] }, modules: [{ uuid: '11111111-1111-4111-8111-111111111111' }] });
    expect(validatePack([{ path: 'manifest.json', content: m }], [1, 21, 0]).errors.join(' ')).toMatch(/duplicate UUID/);
  });
  it('adds a real PNG for each missing referenced texture', () => {
    const files = [{ path: 'RP/textures/item_texture.json', content: JSON.stringify({ texture_data: { blade: { textures: 'textures/items/blade' } } }) }];
    expect(addMissingTextures(files)).toEqual(['RP/textures/items/blade.png']);
    expect(atob(files[1]!.content).slice(1, 4)).toBe('PNG');
  });
});

describe('packaging engine', () => {
  it('nests one .mcpack per pack inside a .mcaddon, and reads it back', async () => {
    const files = finalizePack([bp, rp], [1, 21, 0]).files;
    const zip = await JSZip.loadAsync(await (await buildArchive(files, true)).arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(['BP.mcpack', 'RP.mcpack']);
    const back = await readArchive(await (await buildArchive(files, true)).arrayBuffer());
    expect(back.map((f) => f.path).sort()).toEqual(['BP/manifest.json', 'RP/manifest.json']);
  });
});
