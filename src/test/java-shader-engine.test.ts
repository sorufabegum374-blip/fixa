import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { runStage, type AiFn } from '@/lib/minecraft/stages.server';
import { runPipeline } from '@/lib/minecraft/orchestrate';
import { JAVA_PROGRAMS, javaPackFormat, validateJavaShader } from '@/lib/minecraft/java-shader';
import { encodePng, proceduralTexture, renderPixelArt } from '@/lib/minecraft/image-engine';
import { normalizePlan } from '@/lib/minecraft/pipeline';

const vsh = '#version 120\nvarying vec2 texcoord;\nvoid main(){\n  gl_Position = ftransform();\n  texcoord = gl_MultiTexCoord0.st;\n}\n';
const fsh = '#version 120\n/* DRAWBUFFERS:0 */\nuniform sampler2D colortex0;\nvarying vec2 texcoord;\nvoid main(){\n  gl_FragData[0] = vec4(texture2D(colortex0, texcoord).rgb, 1.0);\n}\n';

describe('java shader checker', () => {
  it('maps Java versions to resource-pack formats', () => {
    expect(javaPackFormat('1.20.1')).toBe(15);
    expect(javaPackFormat('1.21.4')).toBe(46);
  });
  it('catches the classic AI shader bugs', () => {
    const r = validateJavaShader([
      { path: 'pack.mcmeta', content: '{"pack":{"pack_format":22,"description":"x"}}' },
      { path: 'shaders/final.vsh', content: '#version 120\nvarying vec2 uv;\nvoid main(){ gl_Position = ftransform(); }' },
      { path: 'shaders/final.fsh', content: '#version 120\nuniform vec2 viewWidth;\nvarying vec3 uv;\nvoid main(){ gl_FragColor = texture(colortex0, uv.xy); ' },
    ]).errors.join('\n');
    for (const s of ['viewWidth" must be float', 'texture() needs', 'unbalanced { }', 'uv" is vec3 here but vec2']) expect(r).toContain(s);
  });
  it('accepts a correct program pair', () => {
    const r = validateJavaShader([{ path: 'pack.mcmeta', content: '{"pack":{"pack_format":46,"description":"x"}}' }, { path: 'shaders/final.vsh', content: vsh }, { path: 'shaders/final.fsh', content: fsh }]);
    expect(r.errors).toHaveLength(0);
  });
});

describe('image engine', () => {
  it('writes valid multi-block PNGs', () => {
    const big = Buffer.from(encodePng(proceduralTexture('big', 256, 'icon'), 256, 256), 'base64');
    const at = big.indexOf('IDAT');
    expect(inflateSync(big.subarray(at + 4, at + 4 + big.readUInt32BE(at - 4))).length).toBe(256 * (256 * 4 + 1));
  });
  it('rejects unusable drawings so the fallback takes over', () => {
    expect(renderPixelArt({ palette: [{ key: 'a', color: 'red' }], rows: ['a'] }, 16)).toBeNull();
    expect(renderPixelArt({ palette: { a: '#ff0000' }, rows: Array(16).fill('aaaaaaaaaaaaaaaa') }, 16)).toBeTruthy();
  });
});

describe('staged pipeline', () => {
  it('guarantees required files and drops unsafe plan paths', () => {
    const plan = normalizePlan({ name: 'x', files: [{ path: '../evil', purpose: '' }, { path: 'logo.png', purpose: '' }, { path: 'shaders/final.fsh', purpose: 'ok' }] }, 'java');
    expect(plan.files.length).toBeGreaterThanOrEqual(32);
    expect(plan.files.some((f) => /evil|\.png$/.test(f.path))).toBe(false);
  });
  it('writes, repairs and illustrates a full Java shader pack', async () => {
    let broken = true;
    const ai: AiFn = async (body: any) => {
      const name = body.response_format.json_schema.name, user = body.messages[1].content as string;
      if (name === 'plan') return JSON.stringify({ name: 'Golden Hour', summary: 'warm', contract: 'colortex0 = scene', files: [] });
      if (name === 'files') {
        const paths: string[] = JSON.parse(user.match(/exactly these files: (\[.*?\])/)![1]!);
        const files = paths.map((p) => ({ path: p, content: p.endsWith('.vsh') ? vsh : p.endsWith('.fsh') ? (broken && p.includes('terrain') ? fsh.replace('}\n', '') : fsh) : p.endsWith('.mcmeta') ? '{"pack":{"pack_format":46,"description":"g"}}' : '# text' }));
        return JSON.stringify({ files: paths.length > 3 ? files.slice(0, -1) : files }); // always drops one: must be re-requested
      }
      if (name === 'fix') { broken = false; return JSON.stringify({ files: JSON.parse(user.slice(user.lastIndexOf('\n\n') + 2)).map((f: any) => ({ path: f.path, content: fsh })) }); }
      return JSON.stringify({ images: [{ path: 'pack.png', palette: [{ key: 'a', color: '#ffd24a' }], rows: Array(32).fill('a'.repeat(32)) }] });
    };
    const r = await runPipeline({ kind: 'java', idea: 'golden hour', version: '1.21.4', sleep: async () => {}, call: (stage, p) => runStage({ ...p, stage }, ai) });
    expect(r.errors).toHaveLength(0);
    expect(r.pack.files.length).toBeGreaterThanOrEqual(32);
    for (const p of JAVA_PROGRAMS) expect(r.pack.files.some((f) => f.path === `shaders/${p}.fsh`)).toBe(true);
    expect(r.pack.files.some((f) => f.path === 'pack.png' && f.encoding === 'base64')).toBe(true);
    expect(r.stats.repairRounds).toBe(1);
  });
  it('covers every Bedrock texture even when the AI draws nothing', async () => {
    const man = (t: string) => JSON.stringify({ format_version: 2, header: { name: 'x', description: 'y', uuid: 'a', version: [1, 0, 0], min_engine_version: [1, 21, 0] }, modules: [{ type: t, uuid: 'b', version: [1, 0, 0] }] });
    const content: Record<string, string> = {
      'BP/manifest.json': man('data'), 'RP/manifest.json': man('resources'), 'README.md': '# hi',
      'RP/textures/item_texture.json': JSON.stringify({ texture_data: { sword: { textures: 'textures/items/sword' } } }),
      'RP/entity/imp.entity.json': JSON.stringify({ 'minecraft:client_entity': { description: { identifier: 'nova:imp', textures: { default: 'textures/entity/imp' } } } }),
    };
    const ai: AiFn = async (body: any) => {
      const name = body.response_format.json_schema.name, user = body.messages[1].content as string;
      if (name === 'plan') return JSON.stringify({ name: 'Ember', summary: 's', contract: 'c', files: Object.keys(content).map((path) => ({ path, purpose: 'p' })) });
      if (name === 'files') return JSON.stringify({ files: (JSON.parse(user.match(/exactly these files: (\[.*?\])/)![1]!) as string[]).map((path) => ({ path, content: content[path] ?? '# x' })) });
      return JSON.stringify({ images: [] });
    };
    const r = await runPipeline({ kind: 'addon', idea: 'ember', version: '1.21.0', sleep: async () => {}, call: (stage, p) => runStage({ ...p, stage }, ai) });
    const paths = r.pack.files.map((f) => f.path);
    for (const p of ['BP/pack_icon.png', 'RP/pack_icon.png', 'RP/textures/items/sword.png', 'RP/textures/entity/imp.png']) expect(paths).toContain(p);
    expect(r.errors).toHaveLength(0);
  });
});
