// Image engine: pixel-art specs (drawn by the AI) and procedural fallbacks -> real PNG files.
// Dependency-free (no canvas), so it runs in the browser, Workers and tests alike.
export interface PixelSpec { palette?: Record<string, string> | { key: string; color: string }[]; rows?: string[] }
export type ImageStyle = 'block' | 'item' | 'entity' | 'icon';
export interface ImageJob { path: string; desc: string; size: number; style: ImageStyle; out?: number; proc?: boolean }
type Px = Uint8ClampedArray;

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
function chunk(type: string, data: Uint8Array) {
  const t = new Uint8Array([...type].map((c) => c.charCodeAt(0))), body = new Uint8Array(4 + data.length); body.set(t); body.set(data, 4);
  const out = new Uint8Array(12 + data.length); out.set(be(data.length)); out.set(body, 4); out.set(be(crc32(body)), 8 + data.length); return out;
}
function toBase64(bytes: Uint8Array) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }

/** Encodes RGBA pixels as a PNG (stored deflate blocks, any size) and returns it base64-encoded. */
export function encodePng(rgba: Px, w: number, h: number) {
  const stride = w * 4 + 1, raw = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * stride + 1);
  let a = 1, b = 0; for (let i = 0; i < raw.length; i++) { a = (a + raw[i]!) % 65521; b = (b + a) % 65521; }
  const blocks = Math.max(1, Math.ceil(raw.length / 65535)), z = new Uint8Array(2 + raw.length + blocks * 5 + 4); let o = 0;
  z[o++] = 0x78; z[o++] = 0x01;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, (i + 1) * 65535), n = part.length;
    z[o++] = i === blocks - 1 ? 1 : 0; z[o++] = n & 255; z[o++] = n >> 8; z[o++] = ~n & 255; z[o++] = (~n >> 8) & 255; z.set(part, o); o += n;
  }
  z.set(be(((b << 16) | a) >>> 0), o);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', new Uint8Array([...be(w), ...be(h), 8, 6, 0, 0, 0])), chunk('IDAT', z), chunk('IEND', new Uint8Array())];
  const png = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let p = 0; for (const x of parts) { png.set(x, p); p += x.length; }
  return toBase64(png);
}

export function scaleNearest(px: Px, w: number, h: number, to: number): Px {
  if (to === w && w === h) return px;
  const out = new Uint8ClampedArray(to * to * 4);
  for (let y = 0; y < to; y++) for (let x = 0; x < to; x++) out.set(px.subarray(((Math.floor((y * h) / to) * w) + Math.floor((x * w) / to)) * 4, ((Math.floor((y * h) / to) * w) + Math.floor((x * w) / to)) * 4 + 4), (y * to + x) * 4);
  return out;
}

function hex(c: unknown): [number, number, number] | null {
  const m = typeof c === 'string' ? c.trim().replace(/^#/, '') : '';
  if (/^[0-9a-f]{3}$/i.test(m)) return [...m].map((x) => parseInt(x + x, 16)) as [number, number, number];
  if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(m)) return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)) as [number, number, number];
  return null;
}

/** Renders an AI pixel-art spec. Tolerant of short/long rows; returns null when the drawing is unusable. */
export function renderPixelArt(spec: PixelSpec | null | undefined, size: number): Px | null {
  if (!spec || !Array.isArray(spec.rows) || spec.rows.length < size * 0.6) return null;
  const pal = new Map<string, [number, number, number]>();
  const entries = Array.isArray(spec.palette) ? spec.palette.map((e) => [e?.key, e?.color] as const) : Object.entries(spec.palette ?? {});
  for (const [k, c] of entries) { const rgb = hex(c); if (typeof k === 'string' && k.length === 1 && rgb) pal.set(k, rgb); }
  if (!pal.size) return null;
  const px = new Uint8ClampedArray(size * size * 4); let solid = 0;
  for (let y = 0; y < size; y++) {
    const row = String(spec.rows[y] ?? '');
    for (let x = 0; x < size; x++) { const c = pal.get(row[x] ?? '.'); if (c) { px.set([...c, 255], (y * size + x) * 4); solid++; } }
  }
  return solid >= size * size * 0.04 ? px : null;
}

function rng(seed: string) {
  let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}

/** Deterministic fallback art so a pack never ships a missing or blank texture. */
export function proceduralTexture(seed: string, size: number, style: ImageStyle = 'block'): Px {
  const r = rng(seed), hue = r() * 360, px = new Uint8ClampedArray(size * size * 4);
  const put = (x: number, y: number, c: [number, number, number]) => px.set([...c, 255], (y * size + x) * 4);
  if (style === 'icon') {
    const cells = 5, cell = Math.floor(size / (cells + 1)), off = Math.floor((size - cell * cells) / 2), on = hsl(hue, 0.7, 0.55);
    const grid = Array.from({ length: cells }, () => Array.from({ length: Math.ceil(cells / 2) }, () => r() > 0.45));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const t = (x + y) / (2 * size), cx = Math.floor((x - off) / cell), cy = Math.floor((y - off) / cell);
      let c = hsl(hue, 0.5, 0.18 + 0.14 * t);
      if (cx >= 0 && cx < cells && cy >= 0 && cy < cells && grid[cy]![cx < 3 ? cx : cells - 1 - cx]) c = on;
      put(x, y, c);
    }
  } else if (style === 'item') {
    const c0 = size / 2, rad = size * 0.38;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c0, y + 0.5 - c0); if (d > rad) continue;
      put(x, y, d > rad - 1.2 ? hsl(hue, 0.5, 0.18) : hsl(hue, 0.65, 0.42 + 0.22 * (1 - (x + y) / (2 * size)) + (r() - 0.5) * 0.06));
    }
  } else {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) put(x, y, hsl(hue, 0.4, 0.4 + (r() - 0.5) * 0.14 + (style === 'entity' && Math.floor(y / 4) % 2 ? 0.05 : 0)));
  }
  return px;
}

/** Final PNG for one job: the AI drawing when usable, otherwise a procedural fallback. */
export function pngForJob(job: ImageJob, spec?: PixelSpec | null) {
  let px = job.proc ? null : renderPixelArt(spec, job.size);
  const drawn = !!px; px ??= proceduralTexture(job.path + job.desc, job.size, job.style);
  const out = job.out ?? job.size;
  return { content: encodePng(scaleNearest(px, job.size, job.size, out), out, out), drawn };
}
