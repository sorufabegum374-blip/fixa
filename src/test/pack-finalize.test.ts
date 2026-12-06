import { describe, expect, it } from 'vitest';
import { finalizePack, isValidMinecraftVersion, normalizeVersion, safePath } from '@/lib/minecraft/pack';
import { validateTarget } from '@/lib/minecraft/types';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const files = [
  { path: 'BP/manifest.json', content: JSON.stringify({ header: { name: 'B', uuid: 'same', min_engine_version: '1.21.0' }, modules: [{ type: 'data', uuid: 'same' }] }) },
  { path: 'RP/manifest.json', content: JSON.stringify({ header: { name: 'R', uuid: 'same' }, modules: [{ type: 'resources', uuid: 'same' }] }) },
];

describe('pack finalization', () => {
  it('normalizes 1–4 part versions to a 3-number array', () => {
    expect(normalizeVersion('1.21')).toEqual([1, 21, 0]);
    expect(normalizeVersion('26.60')).toEqual([26, 60, 0]);
    expect(normalizeVersion('1.21.80.3')).toEqual([1, 21, 80]);
    expect(normalizeVersion('bad')).toEqual([1, 21, 0]);
  });
  it('accepts numeric Minecraft version inputs and rejects malformed targets', () => {
    expect(isValidMinecraftVersion('1.26.60')).toBe(true);
    expect(isValidMinecraftVersion('1.21.4.2')).toBe(true);
    expect(isValidMinecraftVersion('latest')).toBe(false);
    expect(isValidMinecraftVersion('1..60')).toBe(false);
  });
  it('page validator accepts the same formats the pack route accepts', () => {
    expect(() => validateTarget({ version: '26.60', channel: 'stable' })).not.toThrow();
  });
  it('replaces AI UUIDs with unique server UUIDs and numeric min_engine_version', () => {
    const out = finalizePack(files, [26, 60, 0]);
    const ms = out.files.map((f) => JSON.parse(f.content));
    const ids = ms.flatMap((m) => [m.header.uuid, ...m.modules.map((x: any) => x.uuid)]);
    expect(new Set(ids).size).toBe(4);
    ids.forEach((id) => expect(id).toMatch(uuidRe));
    ms.forEach((m) => expect(m.header.min_engine_version).toEqual([26, 60, 0]));
  });
  it('links BP and RP to each other as dependencies', () => {
    const [bp, rp] = finalizePack(files, [1, 21, 0]).files.map((f) => JSON.parse(f.content));
    expect(bp.dependencies).toContainEqual({ uuid: rp.header.uuid, version: [1, 0, 0] });
    expect(rp.dependencies).toContainEqual({ uuid: bp.header.uuid, version: [1, 0, 0] });
  });
  it('rejects unsafe paths and flags invalid JSON', () => {
    expect(safePath('../x.json')).toBeNull();
    expect(safePath('C:/x')).toBeNull();
    const out = finalizePack([{ path: 'BP/items/a.json', content: '{bad' }], [1, 21, 0]);
    expect(out.warnings).toEqual(['BP/items/a.json is not valid JSON.']);
  });
});
