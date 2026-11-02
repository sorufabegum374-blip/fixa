import JSZip from 'jszip';
import type { PackFile } from './pack';

/** Packaging engine: one .mcpack per pack folder; add-ons nest those inside a .mcaddon. */
export async function buildArchive(files: PackFile[], addon: boolean) {
  const groups = new Map<string, PackFile[]>();
  for (const f of files) { const r = f.path.includes('/') ? f.path.split('/')[0]! : ''; groups.set(r, [...(groups.get(r) ?? []), f]); }
  const packRoots = [...groups.keys()].filter((r) => groups.get(r)!.some((f) => f.path === (r ? `${r}/` : '') + 'manifest.json'));
  const put = (zip: JSZip, f: PackFile, path: string) => zip.file(path, f.content, f.encoding === 'base64' ? { base64: true } : {});
  if (!addon || packRoots.length < 2) {
    const zip = new JSZip(); const r = packRoots[0] ?? '';
    for (const f of files) put(zip, f, r && f.path.startsWith(r + '/') ? f.path.slice(r.length + 1) : f.path);
    return zip.generateAsync({ type: 'blob' });
  }
  const outer = new JSZip();
  for (const r of packRoots) { const inner = new JSZip(); for (const f of groups.get(r)!) put(inner, f, f.path.slice(r.length + 1)); outer.file(`${r}.mcpack`, await inner.generateAsync({ type: 'uint8array' })); }
  for (const f of files) if (!packRoots.some((r) => f.path.startsWith(r + '/'))) put(outer, f, f.path);
  return outer.generateAsync({ type: 'blob' });
}

/** Reads an uploaded .mcpack/.mcaddon/.zip (including nested packs) into text files for checking. */
export async function readArchive(data: ArrayBuffer, prefix = ''): Promise<PackFile[]> {
  const zip = await JSZip.loadAsync(data), out: PackFile[] = [];
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    if (/\.(mcpack|zip)$/i.test(entry.name)) out.push(...await readArchive(await entry.async('arraybuffer'), prefix + entry.name.replace(/\.\w+$/, '') + '/'));
    else if (/\.(json|js|lang|mcfunction|md|txt)$/i.test(entry.name)) out.push({ path: prefix + entry.name, content: await entry.async('string') });
    else out.push({ path: prefix + entry.name, content: '', encoding: 'base64' });
  }
  return out.slice(0, 400);
}
