// Server side of the staged pack pipeline. The AI function is injected, so this is unit-testable offline.
import { safePath, type PackFile } from './pack';
import { FILES_SCHEMA, IMAGES_SCHEMA, PLAN_SCHEMA, filesPrompt, fixPrompt, imagesPrompt, isKind, normalizePlan, planPrompt, systemPrompt, type Plan } from './pipeline';
import { pngForJob, type ImageJob, type ImageStyle, type PixelSpec } from './image-engine';

export type AiFn = (body: Record<string, unknown>, model?: string) => Promise<string>;
export type Stage = 'plan' | 'files' | 'fix' | 'images';
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
const fmt = (name: string, schema: unknown) => ({ type: 'json_schema', json_schema: { name, strict: true, schema } });
const STYLES: ImageStyle[] = ['block', 'item', 'entity', 'icon'];

/** Tolerant JSON reader: strips code fences and falls back to the outermost {...}. */
export function parseJson(text: string): any {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* fall through */ } }
  throw fail(502, 'The AI returned unreadable JSON. Please try again.');
}
const textFiles = (v: unknown, allowed?: Set<string>, cap = 12): PackFile[] =>
  (Array.isArray(v) ? v : []).flatMap((f: any) => { const p = safePath(String(f?.path ?? '')); return p && typeof f?.content === 'string' && (!allowed || allowed.has(p)) ? [{ path: p, content: f.content.slice(0, 120_000) }] : []; }).slice(0, cap);

export async function runStage(body: any, ai: AiFn, model?: string) {
  const kind = body?.kind;
  if (!isKind(kind)) throw fail(400, 'Choose a pack type.');
  const version = String(body.version ?? '').slice(0, 24), idea = String(body.idea ?? '').trim().slice(0, 1500), sys = systemPrompt(kind, version), knowledge = typeof body.knowledge === "string" && body.knowledge.trim() ? body.knowledge.slice(0, 12_000) : undefined;
  switch (body.stage as Stage) {
    case 'plan': {
      if (!idea) throw fail(400, 'Describe your idea.');
      const raw = parseJson(await ai({ response_format: fmt('plan', PLAN_SCHEMA), messages: [{ role: 'system', content: `${sys}\n\n${planPrompt(kind, knowledge)}` }, { role: 'user', content: idea }] }, model));
      return { plan: normalizePlan(raw, kind) };
    }
    case 'files': {
      const plan: Plan = normalizePlan(body.plan, kind), ok = new Set(plan.files.map((f) => f.path));
      const paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter((p: string) => ok.has(p)).slice(0, 6);
      if (!paths.length) throw fail(400, 'No planned files requested.');
      const raw = parseJson(await ai({ response_format: fmt('files', FILES_SCHEMA), messages: [{ role: 'system', content: sys }, { role: 'user', content: `${filesPrompt(plan, paths, knowledge)}\n\nUser idea: ${idea}` }] }, model));
      const files = textFiles(raw.files, new Set(paths), 6).filter((f) => f.content.trim());
      return { files, missing: paths.filter((p: string) => !files.some((f) => f.path === p)) };
    }
    case 'fix': {
      const input = textFiles(body.files, undefined, 8), errors = (Array.isArray(body.errors) ? body.errors : []).map(String).slice(0, 40);
      if (!input.length || !errors.length) return { files: [] };
      const raw = parseJson(await ai({ response_format: fmt('fix', FILES_SCHEMA), messages: [{ role: 'system', content: sys }, { role: 'user', content: `${fixPrompt(errors)}\n\n${JSON.stringify(input)}` }] }, model));
      return { files: textFiles(raw.files, new Set(input.map((f) => f.path)), 8) };
    }
    case 'images': {
      const jobs: ImageJob[] = (Array.isArray(body.jobs) ? body.jobs : []).slice(0, 6).flatMap((j: any) => {
        const path = safePath(String(j?.path ?? '')); const size = [16, 32, 64].includes(j?.size) ? j.size : 0;
        return path && size ? [{ path, desc: String(j.desc ?? '').slice(0, 300), size, style: STYLES.includes(j.style) ? j.style : 'item', out: Math.min(Math.max(+j.out || size, size), 256), proc: !!j.proc }] : [];
      });
      const specs = new Map<string, PixelSpec>(), drawable = jobs.filter((j) => !j.proc);
      if (drawable.length) {
        try {
          const raw = parseJson(await ai({ response_format: fmt('images', IMAGES_SCHEMA), messages: [{ role: 'system', content: 'You are a Minecraft pixel artist. Follow the output format exactly.' }, { role: 'user', content: imagesPrompt(drawable) }] }, model));
          for (const m of raw.images ?? []) if (m?.path) specs.set(String(m.path), m);
        } catch (e) { const s = (e as { status?: number }).status; if (s === 429 || s === 402) throw e; /* otherwise fall back to procedural art */ }
      }
      let drawn = 0;
      const files: PackFile[] = jobs.map((j) => { const r = pngForJob(j, specs.get(j.path)); if (r.drawn) drawn++; return { path: j.path, content: r.content, encoding: 'base64' as const }; });
      return { files, drawn, fallback: jobs.length - drawn };
    }
    default: throw fail(400, 'Unknown stage.');
  }
}
