// Minimal ZIP reader (no dependencies): works in the browser and in Node 18+ through DecompressionStream.
// Handles .zip, .mcpack, .mcaddon, .mcworld, .mctemplate, including archives nested inside archives.
// Binary files (png, ogg, LevelDB tables, ...) are listed but never inflated, so a 500 MB world stays cheap.
import type { ImportedFile } from './types';

export interface ZipEntry { path: string; size: number; compressedSize: number; method: number; offset: number; dir: boolean }

export const ARCHIVE_EXT = /\.(?:zip|mcpack|mcaddon|mcworld|mctemplate)$/i;
const TEXT_EXT = /\.(?:json|mcmeta|js|mjs|cjs|ts|lang|txt|md|properties|vsh|fsh|gsh|csh|glsl|inc|h|molang|mcfunction|material|material\.json)$/i;
const MAX_TEXT = 400_000;       // bytes per text file
const MAX_BYTES_FILE = 2_000_000;
const MAX_ENTRIES = 60_000;
const MAX_READ_TOTAL = 120_000_000; // total bytes that are ever inflated per import
const MAX_DEPTH = 3;

const u16 = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number) => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;

export const isZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5);

/** Normalises a ZIP path and rejects anything that could escape the pack (.., absolute paths, macOS metadata). */
export function cleanPath(p: string): string | undefined {
  const s = p.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
  if (!s || s.split('/').some((x) => x === '..') || s.startsWith('__MACOSX/') || /(^|\/)\.DS_Store$/.test(s)) return undefined;
  return s;
}

export function listZip(buf: Uint8Array): ZipEntry[] {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (u32(buf, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a valid ZIP archive (end of central directory not found).');
  const count = u16(buf, eocd + 10), cdOffset = u32(buf, eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('ZIP64 archives are not supported yet.');
  const out: ZipEntry[] = []; let p = cdOffset;
  for (let i = 0; i < count && out.length < MAX_ENTRIES; i++) {
    if (p + 46 > buf.length || u32(buf, p) !== 0x02014b50) throw new Error('The ZIP central directory is damaged.');
    const flags = u16(buf, p + 8), method = u16(buf, p + 10), compressedSize = u32(buf, p + 20), size = u32(buf, p + 24);
    const nameLen = u16(buf, p + 28), extraLen = u16(buf, p + 30), commentLen = u16(buf, p + 32), offset = u32(buf, p + 42);
    if (flags & 1) throw new Error('This archive is password protected, so it cannot be read.');
    const name = new TextDecoder('utf-8').decode(buf.subarray(p + 46, p + 46 + nameLen));
    const path = cleanPath(name);
    if (path) out.push({ path: path.replace(/\/$/, ''), size, compressedSize, method, offset, dir: name.endsWith('/') });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function inflateRaw(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader(), parts: Uint8Array[] = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new Error('A file inside the archive is larger than its declared size (possible zip bomb).'); }
    parts.push(value);
  }
  const out = new Uint8Array(total); let o = 0; for (const c of parts) { out.set(c, o); o += c.length; }
  return out;
}

export async function readZipEntry(buf: Uint8Array, e: ZipEntry): Promise<Uint8Array> {
  if (u32(buf, e.offset) !== 0x04034b50) throw new Error(`Damaged ZIP entry: ${e.path}`);
  const start = e.offset + 30 + u16(buf, e.offset + 26) + u16(buf, e.offset + 28);
  const raw = buf.subarray(start, start + e.compressedSize);
  if (e.method === 0) return raw;
  if (e.method === 8) return inflateRaw(raw, Math.max(e.size, 1) + 1024);
  throw new Error(`Unsupported ZIP compression method ${e.method} (${e.path}).`);
}

export interface ReadOptions { depth?: number; budget?: { left: number }; prefix?: string }

/**
 * Lists every file in an archive. Small text files get their text, level.dat gets its bytes, everything else is
 * only listed with its size. Nested archives (.mcpack inside .mcaddon / .mcworld) are opened under "<name>/".
 */
export async function readArchive(data: Uint8Array, opts: ReadOptions = {}): Promise<ImportedFile[]> {
  const depth = opts.depth ?? 0, budget = opts.budget ?? { left: MAX_READ_TOTAL }, prefix = opts.prefix ?? '';
  const out: ImportedFile[] = [];
  for (const e of listZip(data)) {
    if (e.dir) continue;
    const path = prefix + e.path;
    try {
      if (ARCHIVE_EXT.test(e.path) && depth < MAX_DEPTH && e.size <= 80_000_000 && budget.left > e.size) {
        budget.left -= e.size;
        out.push(...await readArchive(await readZipEntry(data, e), { depth: depth + 1, budget, prefix: path + '/' }));
        continue;
      }
      const isText = TEXT_EXT.test(e.path) && e.size <= MAX_TEXT, isLevel = /(^|\/)level\.dat$/.test(e.path) && e.size <= MAX_BYTES_FILE;
      if ((isText || isLevel) && budget.left > e.size) {
        budget.left -= e.size;
        const bytes = await readZipEntry(data, e);
        out.push(isText ? { path, size: e.size, text: new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '') } : { path, size: e.size, bytes });
      } else out.push({ path, size: e.size });
    } catch (err) {
      if (/password|ZIP64|not a valid/i.test(String((err as Error).message))) throw err;
      out.push({ path, size: e.size }); // one unreadable entry never stops the whole import
    }
  }
  return out;
}
