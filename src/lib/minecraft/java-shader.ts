// Java Edition (Iris / OptiFine) shader-pack knowledge + static checker. Pure and dependency-free.
export type JFile = { path: string; content: string; encoding?: 'base64' };
export interface JReport { errors: string[]; warnings: string[] }

/** Every program a complete shader pack ships; a missing one silently falls back to vanilla rendering. */
export const JAVA_PROGRAMS = [
  'composite', 'composite1', 'final', 'gbuffers_basic', 'gbuffers_textured', 'gbuffers_terrain', 'gbuffers_water',
  'gbuffers_skybasic', 'gbuffers_skytextured', 'gbuffers_clouds', 'gbuffers_entities', 'gbuffers_hand', 'gbuffers_weather', 'shadow',
] as const;

export function javaRequiredPaths() {
  return ['pack.mcmeta', 'README.md', 'shaders/shaders.properties', 'shaders/lang/en_US.lang', ...JAVA_PROGRAMS.flatMap((p) => [`shaders/${p}.vsh`, `shaders/${p}.fsh`])];
}

// Resource-pack formats by Java version (highest matching row wins). Newer builds than the last row reuse it.
const FORMATS: [number[], number][] = [
  [[1, 21, 7], 64], [[1, 21, 6], 63], [[1, 21, 5], 55], [[1, 21, 4], 46], [[1, 21, 2], 42], [[1, 21, 0], 34], [[1, 20, 5], 32],
  [[1, 20, 3], 22], [[1, 20, 2], 18], [[1, 20, 0], 15], [[1, 19, 4], 13], [[1, 19, 3], 12], [[1, 19, 0], 9], [[1, 18, 0], 8], [[1, 17, 0], 7], [[1, 16, 2], 6],
];
export function javaPackFormat(version: string) {
  const v = (version.match(/\d+/g) ?? []).map(Number); while (v.length < 3) v.push(0);
  for (const [min, f] of FORMATS) { let d = 0; for (let i = 0; i < 3 && !d; i++) d = v[i]! - min[i]!; if (d >= 0) return f; }
  return 6;
}
export const defaultMcmeta = (name: string, version: string) => JSON.stringify({ pack: { pack_format: javaPackFormat(version), description: name } }, null, 2);

/** Well-known Iris/OptiFine uniforms and their GLSL types: a wrong declaration is the most common AI shader bug. */
const UNIFORMS: Record<string, string> = {
  sunPosition: 'vec3', moonPosition: 'vec3', upPosition: 'vec3', shadowLightPosition: 'vec3', cameraPosition: 'vec3', previousCameraPosition: 'vec3', fogColor: 'vec3', skyColor: 'vec3',
  gbufferModelView: 'mat4', gbufferModelViewInverse: 'mat4', gbufferProjection: 'mat4', gbufferProjectionInverse: 'mat4', gbufferPreviousModelView: 'mat4', gbufferPreviousProjection: 'mat4',
  shadowModelView: 'mat4', shadowModelViewInverse: 'mat4', shadowProjection: 'mat4', shadowProjectionInverse: 'mat4',
  frameTimeCounter: 'float', viewWidth: 'float', viewHeight: 'float', near: 'float', far: 'float', rainStrength: 'float', wetness: 'float', sunAngle: 'float', shadowAngle: 'float', eyeAltitude: 'float', aspectRatio: 'float', frameTime: 'float',
  worldTime: 'int', frameCounter: 'int', isEyeInWater: 'int',
  texture: 'sampler2D', lightmap: 'sampler2D', normals: 'sampler2D', specular: 'sampler2D', noisetex: 'sampler2D', depthtex0: 'sampler2D', depthtex1: 'sampler2D', depthtex2: 'sampler2D',
  shadowtex0: 'sampler2D', shadowtex1: 'sampler2D', shadowcolor0: 'sampler2D', shadowcolor1: 'sampler2D',
  ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`colortex${i}`, 'sampler2D'])),
};

/** Removes comments and string literals so counting and regex checks never trip over them. */
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ').replace(/"[^"\n]*"/g, '""');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

function interfaces(src: string, vertex: boolean) {
  const out = new Map<string, string>();
  const re = vertex ? /^\s*(?:varying|(?:flat\s+|smooth\s+)?out)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)/gm : /^\s*(?:varying|(?:flat\s+|smooth\s+)?in)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)/gm;
  for (const m of src.matchAll(re)) if (!m[2]!.startsWith('gl_')) out.set(m[2]!, m[1]!);
  return out;
}

export function validateJavaShader(files: JFile[]): JReport {
  const errors: string[] = [], warnings: string[] = [];
  const by = new Map(files.map((f) => [f.path, f]));
  const mc = by.get('pack.mcmeta');
  if (!mc) errors.push('pack.mcmeta: file is missing.');
  else {
    let j: any; try { j = JSON.parse(mc.content); } catch { errors.push('pack.mcmeta: not valid JSON.'); }
    if (j && typeof j.pack?.pack_format !== 'number') errors.push('pack.mcmeta: "pack.pack_format" must be a number.');
  }
  const progs = files.filter((f) => /^shaders\/(?:.+\/)?[^/]+\.(vsh|fsh|gsh)$/.test(f.path));
  if (!progs.length) errors.push('shaders/: no .vsh/.fsh programs found.');
  const missing = javaRequiredPaths().filter((p) => !by.has(p) && p !== 'pack.mcmeta');
  if (missing.length) warnings.push(`Missing ${missing.length} expected file(s) (those stages fall back to vanilla): ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''}`);

  for (const f of progs) {
    const raw = f.content, src = strip(raw), isF = /\.fsh$/.test(f.path), isV = /\.vsh$/.test(f.path);
    const ver = src.match(/^\s*#version\s+(\d+)(?:\s+(\w+))?/m);
    if (!ver) errors.push(`${f.path}: first line must be a #version directive (e.g. #version 120).`);
    const n = ver ? +ver[1]! : 120, profile = ver?.[2] ?? '';
    if (!/\bvoid\s+main\s*\(/.test(src)) errors.push(`${f.path}: missing void main().`);
    if (count(src, /\{/g) !== count(src, /\}/g)) errors.push(`${f.path}: unbalanced { } braces.`);
    if (count(src, /\(/g) !== count(src, /\)/g)) errors.push(`${f.path}: unbalanced ( ) parentheses.`);
    if (raw.length > 200_000) warnings.push(`${f.path}: very large (${Math.round(raw.length / 1024)} KB).`);
    for (const m of src.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)(?:\s*\[[^\]]*\])?\s*;/g)) {
      const want = UNIFORMS[m[2]!];
      if (want && want !== m[1]) errors.push(`${f.path}: uniform "${m[2]}" must be ${want}, not ${m[1]}.`);
    }
    if (n < 130) {
      if (/\blayout\s*\(/.test(src)) errors.push(`${f.path}: layout(...) needs #version 130+; this file uses #version ${n}.`);
      if (/^\s*(in|out)\s+\w+\s+\w+\s*;/m.test(src)) errors.push(`${f.path}: in/out needs #version 130+; use varying with #version ${n}.`);
      if (/\btexture\s*\(/.test(src)) errors.push(`${f.path}: texture() needs #version 130+; use texture2D() with #version ${n}.`);
    }
    if (n >= 140 && profile !== 'compatibility' && /\b(gl_Vertex|gl_Color|gl_Normal|gl_MultiTexCoord\d|gl_FragData|gl_FragColor|gl_ModelViewMatrix|gl_ProjectionMatrix|ftransform)\b/.test(src)) errors.push(`${f.path}: legacy built-ins need "#version ${n} compatibility".`);
    if (isF && !/gl_FragData|gl_FragColor|\bout\s+(?:highp\s+)?vec4/.test(src)) warnings.push(`${f.path}: never writes an output colour.`);
    if (isF && /gl_FragData\s*\[\s*[1-9]/.test(src) && !/DRAWBUFFERS/.test(raw)) warnings.push(`${f.path}: writes colortex1+ but has no /* DRAWBUFFERS:... */ comment.`);
    for (const m of raw.matchAll(/^\s*#include\s+"([^"]+)"/gm)) {
      const p = m[1]!.startsWith('/') ? 'shaders' + m[1] : f.path.replace(/[^/]+$/, '') + m[1];
      if (!by.has(p)) errors.push(`${f.path}: #include "${m[1]}" points to a missing file.`);
    }
    if (isF) {
      const vs = by.get(f.path.replace(/\.fsh$/, '.vsh'));
      if (vs) {
        const prov = interfaces(strip(vs.content), true);
        for (const [name, type] of interfaces(src, false)) {
          if (!prov.has(name)) errors.push(`${f.path}: varying "${name}" is not written by ${vs.path} (link error).`);
          else if (prov.get(name) !== type) errors.push(`${f.path}: varying "${name}" is ${type} here but ${prov.get(name)} in ${vs.path}.`);
        }
      } else warnings.push(`${f.path}: no matching .vsh (vanilla vertex stage is used).`);
    }
    if (isV && !by.has(f.path.replace(/\.vsh$/, '.fsh'))) warnings.push(`${f.path}: no matching .fsh.`);
  }
  return { errors, warnings };
}
