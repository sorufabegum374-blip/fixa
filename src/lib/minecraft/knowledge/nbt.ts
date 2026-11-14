// Tiny reader for Bedrock's little-endian NBT, used only for world metadata (level.dat). Best effort: any parse
// problem returns undefined and the importer simply skips the metadata.
export type Nbt = number | bigint | string | Nbt[] | { [k: string]: Nbt } | Uint8Array;

export function parseLevelDat(bytes: Uint8Array): Record<string, Nbt> | undefined {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), td = new TextDecoder('utf-8');
    let p = 8; // 4 bytes storage version + 4 bytes payload length
    const str = () => { const n = dv.getUint16(p, true); p += 2; const s = td.decode(bytes.subarray(p, p + n)); p += n; return s; };
    let nodes = 0;
    const payload = (t: number, depth: number): Nbt => {
      if (depth > 24 || ++nodes > 20000) throw new Error('NBT too deep');
      switch (t) {
        case 1: return dv.getInt8(p++);
        case 2: { const v = dv.getInt16(p, true); p += 2; return v; }
        case 3: { const v = dv.getInt32(p, true); p += 4; return v; }
        case 4: { const v = dv.getBigInt64(p, true); p += 8; return v; }
        case 5: { const v = dv.getFloat32(p, true); p += 4; return v; }
        case 6: { const v = dv.getFloat64(p, true); p += 8; return v; }
        case 7: { const n = dv.getInt32(p, true); p += 4; const v = bytes.subarray(p, p + n); p += n; return v; }
        case 8: return str();
        case 9: { const it = dv.getUint8(p++), n = dv.getInt32(p, true); p += 4; const a: Nbt[] = []; for (let i = 0; i < n && i < 5000; i++) a.push(payload(it, depth + 1)); return a; }
        case 10: { const o: Record<string, Nbt> = {}; for (;;) { const tt = dv.getUint8(p++); if (tt === 0) break; const k = str(); o[k] = payload(tt, depth + 1); } return o; }
        case 11: { const n = dv.getInt32(p, true); p += 4; const a: number[] = []; for (let i = 0; i < n; i++) { a.push(dv.getInt32(p, true)); p += 4; } return a; }
        case 12: { const n = dv.getInt32(p, true); p += 4; p += n * 8; return []; }
        default: throw new Error('Unknown NBT tag');
      }
    };
    if (dv.getUint8(p++) !== 10) return undefined;
    str(); // root name
    const root = payload(10, 0);
    return root && typeof root === 'object' && !Array.isArray(root) && !(root instanceof Uint8Array) ? (root as Record<string, Nbt>) : undefined;
  } catch { return undefined; }
}
