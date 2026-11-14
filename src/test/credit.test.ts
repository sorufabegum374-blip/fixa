import { describe, expect, it } from 'vitest';
import { applyCredit, hasCredit, CREDIT } from '@/lib/minecraft/credit';
import { validateJavaShader } from '@/lib/minecraft/java-shader';
import { deepValidate } from '@/lib/minecraft/deep-validate';

const F = (path: string, content: string | object) => ({ path, content: typeof content === 'string' ? content : JSON.stringify(content) });
const manifest = (extra: object = {}) => F('RP/manifest.json', { format_version: 2, header: { name: 'X', description: 'A cool pack', uuid: 'u', version: [1, 0, 0], min_engine_version: [1, 21, 120] }, modules: [{ type: 'resources' }], ...extra });

describe('credit / watermark (Bedrock)', () => {
  it('stamps manifest metadata, description, README and CREDITS.txt', () => {
    const out = applyCredit([manifest(), F('README.md', '# Pack\nHello')], { kind: 'resource', name: 'X' });
    const m = JSON.parse(out.find((f) => f.path === 'RP/manifest.json')!.content);
    expect(m.metadata.authors[0]).toBe(CREDIT.author);
    expect(m.metadata.generated_with[CREDIT.tool]).toEqual([CREDIT.toolVersion]);
    expect(m.header.description).toBe(`A cool pack - Made with ${CREDIT.brand}`);
    expect(out.find((f) => f.path === 'README.md')!.content).toContain(`Made with ${CREDIT.brand}`);
    expect(hasCredit(out)).toBe(true);
  });
  it('is idempotent and keeps existing authors', () => {
    const once = applyCredit([manifest({ metadata: { authors: ['Sam'], license: 'MIT' } }), F('README.md', 'hi')], { kind: 'resource' });
    const twice = applyCredit(once, { kind: 'resource' });
    expect(twice).toEqual(once);
    const m = JSON.parse(once[0]!.content);
    expect(m.metadata.authors).toEqual([CREDIT.author, 'Sam']);
    expect(m.metadata.license).toBe('MIT');
  });
  it('re-applies the credit when the user deleted it in the editor', () => {
    const credited = applyCredit([manifest(), F('README.md', 'hi')], { kind: 'resource' });
    const stripped = credited.filter((f) => f.path !== 'CREDITS.txt').map((f) => (f.path === 'README.md' ? { ...f, content: 'hi' } : f));
    expect(hasCredit(stripped)).toBe(false);
    expect(hasCredit(applyCredit(stripped, { kind: 'resource' }))).toBe(true);
  });
  it('leaves lang-key descriptions and image files alone', () => {
    const png = { path: 'RP/pack_icon.png', content: 'iVBOR', encoding: 'base64' as const };
    const out = applyCredit([F('RP/manifest.json', { header: { description: 'pack.description' }, modules: [{ type: 'resources' }] }), png], { kind: 'resource' });
    expect(JSON.parse(out[0]!.content).header.description).toBe('pack.description');
    expect(out.find((f) => f.path === png.path)).toBe(png);
  });
  it('adds a comment to scripts without breaking them', () => {
    const files = applyCredit([F('BP/manifest.json', { dependencies: [{ module_name: '@minecraft/server', version: '1.15.0' }], modules: [{ type: 'data' }] }), F('BP/scripts/main.js', "import { world } from '@minecraft/server';\nworld.afterEvents.playerJoin.subscribe(() => {});")], { kind: 'script' });
    expect(files.find((f) => f.path === 'BP/scripts/main.js')!.content.startsWith('// Made with')).toBe(true);
    expect(deepValidate(files, 'script').errors).toHaveLength(0);
  });
});

describe('credit / watermark (existing CREDITS.txt)', () => {
  it('keeps the user\'s own credits and appends a managed section', () => {
    const mine = 'Textures by Alex\nSounds by Sam (CC-BY)\n';
    const out = applyCredit([manifest(), F('CREDITS.txt', mine)], { kind: 'resource', name: 'X' });
    const text = out.find((f) => f.path === 'CREDITS.txt')!.content;
    expect(text.startsWith('Textures by Alex\nSounds by Sam (CC-BY)')).toBe(true);
    expect(text).toContain(`Made with ${CREDIT.brand}`);
    expect(hasCredit(out)).toBe(true);
    expect(out.filter((f) => f.path === 'CREDITS.txt')).toHaveLength(1);
  });
  it('is idempotent for an existing CREDITS.txt and when the user removes only our section', () => {
    const once = applyCredit([manifest(), F('CREDITS.txt', 'Textures by Alex')], { kind: 'resource' });
    expect(applyCredit(once, { kind: 'resource' })).toEqual(once);
    const stripped = once.map((f) => (f.path === 'CREDITS.txt' ? { ...f, content: 'Textures by Alex' } : f));
    const again = applyCredit(stripped, { kind: 'resource' }).find((f) => f.path === 'CREDITS.txt')!.content;
    expect(again.startsWith('Textures by Alex')).toBe(true);
    expect(again.match(/\[fixa-credit\]/g)).toHaveLength(1);
  });
});

describe('credit / watermark (Java shader)', () => {
  const vsh = '#version 120\nvarying vec2 uv;\nvoid main(){ uv = gl_MultiTexCoord0.xy; gl_Position = ftransform(); }\n';
  const fsh = '#version 120\nvarying vec2 uv;\nuniform sampler2D colortex0;\nvoid main(){ gl_FragData[0] = texture2D(colortex0, uv); }\n';
  const pack = [F('pack.mcmeta', { pack: { pack_format: 34, description: 'Sky' } }), F('shaders/final.vsh', vsh), F('shaders/final.fsh', fsh), F('shaders/shaders.properties', 'sliders=\n')];
  it('keeps #version first and adds the credit comment after it', () => {
    const out = applyCredit(pack, { kind: 'java', name: 'Sky' });
    const v = out.find((f) => f.path === 'shaders/final.vsh')!.content.split('\n');
    expect(v[0]).toBe('#version 120');
    expect(v[1]).toBe(`// Made with ${CREDIT.brand}`);
    expect(JSON.parse(out.find((f) => f.path === 'pack.mcmeta')!.content).pack.description).toBe(`Sky | Made with ${CREDIT.brand}`);
    expect(out.find((f) => f.path === 'shaders/shaders.properties')!.content.startsWith('# Made with')).toBe(true);
  });
  it('does not change the shader validation result', () => {
    const before = validateJavaShader(pack), after = validateJavaShader(applyCredit(pack, { kind: 'java' }));
    expect(after.errors).toEqual(before.errors);
  });
  it('is idempotent', () => {
    const once = applyCredit(pack, { kind: 'java' });
    expect(applyCredit(once, { kind: 'java' })).toEqual(once);
  });
});
