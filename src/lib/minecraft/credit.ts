// Credit / watermark: every generated pack says it was made by this app. The credit is applied at the end of the
// pipeline AND again on download, so deleting it in the file editor does not stick. Pure and browser-safe;
// applying it twice changes nothing (idempotent).
import type { PackFile } from './pack';

export interface CreditConfig { brand: string; author: string; url: string; tool: string; toolVersion: string }

/** Edit these values to rebrand the credit everywhere (set `url` to your site to include it). */
export const CREDIT: CreditConfig = { brand: 'Fixa', author: 'Fixa', url: '', tool: 'fixa', toolVersion: '1.0.0' };

const MARK = 'fixa-credit';
const parse = (s: string): any => { try { return JSON.parse(s); } catch { return undefined; } };
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const base = (p: string) => p.split('/').pop() ?? p;
const has = (text: string, c: CreditConfig) => text.toLowerCase().includes(c.brand.toLowerCase());

/** Bedrock: metadata.authors + metadata.generated_with (the standard "made with" marker) + a short description suffix. */
function manifestCredit(f: PackFile, c: CreditConfig, tag: string): PackFile {
  const m = parse(f.content);
  if (!m || typeof m !== 'object' || Array.isArray(m)) return f;
  const meta = obj(m.metadata);
  const authors: string[] = (Array.isArray(meta['authors']) ? meta['authors'] : []).filter((a: unknown) => typeof a === 'string');
  if (!authors.some((a) => a.toLowerCase() === c.author.toLowerCase())) authors.unshift(c.author);
  m.metadata = { ...meta, authors, ...(c.url && !meta['url'] ? { url: c.url } : {}), generated_with: { ...obj(meta['generated_with']), [c.tool]: [c.toolVersion] } };
  const d = m.header?.description;
  // A "pack.description" lang key must stay a key, so only plain-text descriptions get the suffix.
  if (typeof d === 'string' && !d.startsWith('pack.') && !has(d, c)) m.header.description = d ? `${d} - ${tag}` : tag;
  const next = JSON.stringify(m, null, 2);
  return next === f.content ? f : { ...f, content: next };
}

function creditFile(f: PackFile, c: CreditConfig, tag: string): PackFile {
  const p = f.path;
  if (base(p) === 'manifest.json') return manifestCredit(f, c, tag);
  if (p === 'pack.mcmeta') {
    const j = parse(f.content), d = j?.pack?.description;
    if (typeof d !== 'string' || has(d, c)) return f;
    j.pack.description = d ? `${d} | ${tag}` : tag;
    return { ...f, content: JSON.stringify(j, null, 2) };
  }
  if (p === 'README.md') {
    if (f.content.includes(MARK)) return f;
    const link = c.url ? ` - [${c.url}](${c.url})` : '';
    return { ...f, content: `${f.content.replace(/\s*$/, '')}\n\n---\n<!-- ${MARK} -->\n${tag}${link}. Please keep this credit when you share or re-upload this pack.\n` };
  }
  // GLSL: a comment right after #version keeps the file valid (#version must stay the first directive).
  if (/^shaders\/.+\.(vsh|fsh|gsh)$/.test(p)) {
    if (f.content.includes(tag)) return f;
    const next = f.content.replace(/^([ \t]*#version[^\r\n]*\r?\n)/m, `$1// ${tag}\n`);
    return next === f.content ? f : { ...f, content: next };
  }
  if (p === 'shaders/shaders.properties') return f.content.includes(tag) ? f : { ...f, content: `# ${tag}\n${f.content}` };
  if (/(^|\/)scripts\/.+\.js$/.test(p)) return f.content.includes(tag) ? f : { ...f, content: `// ${tag}\n${f.content}` };
  return f;
}

export function applyCredit(files: PackFile[], opts: { kind: string; name?: string; credit?: CreditConfig }): PackFile[] {
  const c = opts.credit ?? CREDIT, tag = `Made with ${c.brand}`;
  const out = files.map((f) => (f.encoding ? f : creditFile(f, c, tag)));
  const cur = out.find((f) => f.path === 'CREDITS.txt');
  if (!cur?.encoding && !cur?.content.includes(MARK)) {
    const notice = [`[${MARK}]`, tag + (c.url ? ` - ${c.url}` : ''), '', `Pack: ${opts.name ?? 'Untitled'}`, `Type: ${opts.kind}`, '', 'This pack was generated with ' + c.brand + '. Please keep this credit when you share or re-upload it.', `[/${MARK}]`, ''].join('\n');
    // An existing CREDITS.txt belongs to the user: keep every line and append our own managed section after it.
    if (cur) out[out.indexOf(cur)] = { ...cur, content: `${cur.content.replace(/\s*$/, '')}\n\n${notice}` }; else out.push({ path: 'CREDITS.txt', content: notice });
  }
  return out;
}

/** True when the pack carries the credit file (used by tests and quality checks). */
export const hasCredit = (files: PackFile[]) => files.some((f) => f.path === 'CREDITS.txt' && f.content.includes(MARK));
