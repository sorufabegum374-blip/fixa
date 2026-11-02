// Tiny dependency-free PNG encoder for 16×16 placeholder textures (works in browser and Workers).
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc(bytes: Uint8Array) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
function chunk(type: string, data: number[]) { const t = [...type].map((c) => c.charCodeAt(0)); return [...u32(data.length), ...t, ...data, ...u32(crc(new Uint8Array([...t, ...data])))]; }

export function placeholderPng(seed: string, size = 16) {
  let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const base = [64 + (h & 127), 64 + ((h >> 8) & 127), 64 + ((h >> 16) & 127)];
  const raw: number[] = [];
  for (let y = 0; y < size; y++) { raw.push(0); for (let x = 0; x < size; x++) { const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1; const f = edge ? 0.55 : (x + y) % 4 < 2 ? 1 : 0.85; raw.push(...base.map((c) => Math.round(c * f)), 255); } }
  let a = 1, b = 0; for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521; }
  const z = [0x78, 0x01, 0x01, raw.length & 255, raw.length >> 8, ~raw.length & 255, (~raw.length >> 8) & 255, ...raw, ...u32(((b << 16) | a) >>> 0)];
  const bytes = [137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...u32(size), ...u32(size), 8, 6, 0, 0, 0]), ...chunk('IDAT', z), ...chunk('IEND', [])];
  let s = ''; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s);
}
