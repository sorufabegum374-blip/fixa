// Deterministic fixes that run BEFORE any AI repair: instant, free, and they never get a file wrong.
// Pure and browser-safe.
import type { PackFile } from './pack';

const parse = (s: string): any => { try { return JSON.parse(s); } catch { return undefined; } };
const root = (p: string) => (p.includes('/') ? p.split('/')[0] + '/' : '');

/**
 * Files that only Vibrant Visuals reads: the keyframe JSON folders, texture sets, the *_mer PNG/TGA maps (metalness /
 * emissive / roughness) and the cubemap + local lighting configuration folders. The fogs/ folder is classic
 * RenderDragon and is deliberately not listed.
 */
export const VIBRANT_FILE = /(^|\/)(?:atmospherics|lighting|color_grading|water|pbr|cubemaps|local_lighting)\/[^/]+\.json$|\.texture_set\.json$|_mer\.(?:png|tga)$/i;

/** Vibrant Visuals needs min_engine_version 1.21.120 or higher (Microsoft validator rule CHKMANIF134). */
export const VV_MIN_ENGINE: [number, number, number] = [1, 21, 120];

/** Reads a manifest version written as [1, 21, 120] or "1.21.120"; undefined when it is neither. */
export function parseEngineVersion(v: unknown): number[] | undefined {
  if (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n))) return v as number[];
  if (typeof v === 'string') { const m = v.trim().match(/^(\d+)\.(\d+)\.(\d+)$/); if (m) return [+m[1]!, +m[2]!, +m[3]!]; }
  return undefined;
}
export const olderThan = (v: number[], min: readonly number[]) => { for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i]! < min[i]!; return false; };

/**
 * Removes comments and trailing commas from JSON text WITHOUT touching string contents. A hand-written scanner is
 * used instead of regular expressions because "/* x *\/" or "//" inside a string ("Dragon /* fire *\/ Boss",
 * "https://...") is data, not a comment. An unterminated block comment leaves the text unchanged.
 */
export function stripJsonc(src: string): string {
  const n = src.length;
  const skipString = (i: number) => { let j = i + 1; while (j < n && src[j] !== '"') { if (src[j] === '\\') j++; j++; } return Math.min(j + 1, n); };
  let out = '', i = 0;
  while (i < n) {
    const c = src[i]!;
    if (c === '"') { const e = skipString(i); out += src.slice(i, e); i = e; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n' && src[i] !== '\r') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) return src; out += ' '; i = e + 2; continue; }
    out += c; i++;
  }
  // Second pass on the comment-free text: drop a comma that is directly followed by } or ] (outside strings).
  const m = out.length; let res = ''; i = 0;
  while (i < m) {
    const c = out[i]!;
    if (c === '"') { let j = i + 1; while (j < m && out[j] !== '"') { if (out[j] === '\\') j++; j++; } const e = Math.min(j + 1, m); res += out.slice(i, e); i = e; continue; }
    if (c === ',') { let j = i + 1; while (j < m && /\s/.test(out[j]!)) j++; if (out[j] === '}' || out[j] === ']') { i++; continue; } }
    res += c; i++;
  }
  return res;
}

/**
 * Removes a BOM, trailing commas and comments from JSON files that do not parse. A change is kept only when the
 * cleaned text parses, so valid files are never touched. Must run before finalizePack, which rebuilds manifests
 * from their parsed JSON (an unparsable manifest would otherwise be thrown away).
 */
export function sanitizeJsonFiles(files: PackFile[]) {
  const fixed: string[] = [];
  const out = files.map((f) => {
    if (f.encoding || !/\.(json|mcmeta)$/.test(f.path)) return f;
    const raw = f.content.replace(/^\uFEFF/, '');
    if (parse(raw) !== undefined) return raw === f.content ? f : { ...f, content: raw };
    const cleaned = stripJsonc(raw);
    if (parse(cleaned) === undefined) return f;
    fixed.push(f.path);
    return { ...f, content: cleaned };
  });
  return { files: out, fixed };
}

/**
 * Minecraft ignores Vibrant Visuals files unless the resource pack manifest declares the "pbr" capability AND
 * min_engine_version is 1.21.120 or higher. Both are repaired here, so the pack is valid after auto-fix.
 * Existing capabilities (for example "raytraced") are kept.
 */
export function fixVibrantCapability(files: PackFile[]) {
  const fixed: string[] = [];
  const roots = new Set(files.filter((f) => VIBRANT_FILE.test(f.path)).map((f) => root(f.path)));
  const out = files.map((f) => {
    if (f.encoding || f.path.split('/').pop() !== 'manifest.json' || !roots.has(root(f.path))) return f;
    const m = parse(f.content);
    if (!m || typeof m !== 'object' || !(Array.isArray(m.modules) && m.modules.some((x: any) => x?.type === 'resources'))) return f;
    let changed = false;
    const caps: unknown[] = Array.isArray(m.capabilities) ? m.capabilities : [];
    if (!caps.includes('pbr')) { m.capabilities = [...caps, 'pbr']; changed = true; }
    const header = m.header && typeof m.header === 'object' ? m.header : (m.header = {});
    const cur = header.min_engine_version, ver = parseEngineVersion(cur);
    if (ver ? olderThan(ver, VV_MIN_ENGINE) : cur === undefined) {
      header.min_engine_version = typeof cur === 'string' ? VV_MIN_ENGINE.join('.') : [...VV_MIN_ENGINE];
      changed = true;
    }
    if (!changed) return f;
    fixed.push(f.path);
    return { ...f, content: JSON.stringify(m, null, 2) };
  });
  return { files: out, fixed };
}
export const fixVibrantManifest = fixVibrantCapability;
