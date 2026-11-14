// Client-side orchestrator: plan -> batched file writing -> validate/repair loop -> image engine -> final report.
// Every stage is its own short request, so long packs never hit a request timeout and the UI can show progress.
import { finalizePack, normalizeVersion, type PackFile } from './pack';
import { addMissingTextures, pinScriptVersions, validatePack } from './validate';
import { deepValidate } from './deep-validate';
import { fixVibrantCapability, sanitizeJsonFiles } from './autofix';
import { applyCredit } from './credit';
import { defaultMcmeta } from './java-shader';
import { chunk, collectImageJobs, missingFromPlan, type Kind, type Plan } from './pipeline';
import type { ImageJob } from './image-engine';

export type StageCall = (stage: 'plan' | 'files' | 'fix' | 'images', payload: Record<string, unknown>) => Promise<any>;
export interface Progress { phase: 'plan' | 'files' | 'fix' | 'images' | 'done'; done: number; total: number; message: string }
export interface RunOptions { kind: Kind; idea: string; version: string; model?: string; /** Reference notes learned from imported packs (see knowledge/retrieve.ts). */ knowledge?: string | undefined; call: StageCall; onProgress?: (p: Progress) => void; sleep?: (ms: number) => Promise<void> }
export interface RunResult {
  pack: { name: string; description: string; files: PackFile[] };
  errors: string[]; warnings: string[]; placeholders: string[];
  stats: { planned: number; written: number; images: number; drawn: number; fallback: number; repairRounds: number };
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const retryable = (e: unknown) => [429, 500, 502, 503, 504].includes((e as { status?: number })?.status ?? 0);

export async function runPipeline(o: RunOptions): Promise<RunResult> {
  const { kind, idea, version, model } = o, sleep = o.sleep ?? wait, java = kind === 'java';
  const emit = (phase: Progress['phase'], done: number, total: number, message: string) => o.onProgress?.({ phase, done, total, message });
  const base = { kind, idea, version, model, ...(o.knowledge?.trim() ? { knowledge: o.knowledge.trim().slice(0, 9000) } : {}) };
  const run = async (stage: Parameters<StageCall>[0], payload: Record<string, unknown>) => {
    for (let attempt = 1; ; attempt++) {
      try { return await o.call(stage, { ...base, ...payload }); }
      catch (e) { if (attempt >= 3 || !retryable(e)) throw e; await sleep(1500 * attempt); }
    }
  };
  const engine = normalizeVersion(version);
  /** Structural checks plus deep cross-file/Molang/script/GLSL checks. */
  const check = (list: PackFile[]) => { const a = validatePack(list, engine, kind), d = deepValidate(list, kind); return { errors: [...a.errors, ...d.errors], warnings: [...a.warnings, ...d.warnings] }; };
  const assemble = (list: PackFile[]) => {
    const map = new Map(list.map((f) => [f.path, f]));
    // Deterministic clean-up first (BOM, trailing commas, comments), before manifests are rebuilt from parsed JSON.
    let files = sanitizeJsonFiles([...map.values()]).files;
    if (java) return files;
    files = finalizePack(files, engine).files; pinScriptVersions(files, engine);
    return fixVibrantCapability(files).files;
  };

  emit('plan', 0, 1, 'Planning the pack…');
  const { plan }: { plan: Plan } = await run('plan', {});
  emit('plan', 1, 1, `Plan ready: ${plan.files.length} files`);

  // Write files in batches of 6, two batches at a time; missing files are requested again.
  let written: PackFile[] = [];
  const batches = chunk(plan.files.map((f) => f.path), 6);
  let doneBatches = 0;
  const writeBatch = async (paths: string[]) => {
    let todo = paths;
    for (let pass = 0; pass < 3 && todo.length; pass++) {
      try {
        const r = await run('files', { plan, paths: todo });
        written.push(...r.files);
        todo = todo.filter((p) => !r.files.some((f: PackFile) => f.path === p));
      } catch (e) { if (pass === 2) throw e; }
    }
    emit('files', ++doneBatches, batches.length, `Writing files (${Math.min(doneBatches * 6, plan.files.length)}/${plan.files.length})…`);
  };
  emit('files', 0, batches.length, 'Writing files…');
  for (let i = 0; i < batches.length; i += 2) await Promise.all(batches.slice(i, i + 2).map(writeBatch));
  if (!written.length) throw Object.assign(new Error('The AI did not write any files. Please try again.'), { status: 502 });

  if (java && !written.some((f) => f.path === 'pack.mcmeta')) written.push({ path: 'pack.mcmeta', content: defaultMcmeta(plan.name, version) });
  let files = assemble(written);

  // Validate, then let the AI repair broken files (at most two rounds).
  let rounds = 0, report = check(files);
  while (rounds < 2) {
    const bad = files.filter((f) => !f.encoding && !f.path.endsWith('manifest.json') && report.errors.some((e) => e.startsWith(f.path)));
    if (!bad.length) break;
    emit('fix', rounds, 2, `Repairing ${bad.length} file(s)…`); rounds++;
    try {
      const r = await run('fix', { files: bad.slice(0, 8), errors: report.errors.filter((e) => bad.some((f) => e.startsWith(f.path))) });
      const byPath = new Map<string, PackFile>(files.map((f) => [f.path, f]));
      for (const f of r.files as PackFile[]) byPath.set(f.path, { path: f.path, content: f.content });
      files = assemble([...byPath.values()]);
      report = check(files);
    } catch { break; }
  }

  // Image engine: pack icon(s) + every referenced texture. Same-size jobs share a request.
  const jobs = collectImageJobs(files, kind, plan.name, idea);
  const groups: ImageJob[][] = [];
  for (const size of [...new Set(jobs.map((j) => j.size))]) groups.push(...chunk(jobs.filter((j) => j.size === size), 6));
  let drawn = 0, fallback = 0, doneImg = 0;
  emit('images', 0, jobs.length, jobs.length ? `Drawing ${jobs.length} image(s)…` : 'No images needed');
  for (const g of groups) {
    try {
      const r = await run('images', { jobs: g });
      files.push(...(r.files as PackFile[])); drawn += r.drawn; fallback += r.fallback;
    } catch { /* addMissingTextures below covers any gap */ }
    doneImg += g.length; emit('images', doneImg, jobs.length, `Drawing images (${doneImg}/${jobs.length})…`);
  }

  const placeholders = java ? [] : addMissingTextures(files);
  files = applyCredit(files, { kind, name: plan.name }); // watermark: made with this app (re-applied on download)
  report = check(files);
  const images = files.filter((f) => f.encoding === 'base64').length;
  emit('done', 1, 1, `Done: ${files.length} files`);
  return {
    pack: { name: plan.name, description: plan.summary, files },
    errors: report.errors, warnings: [...report.warnings, ...(missingFromPlan(plan, files).length ? [`${missingFromPlan(plan, files).length} planned file(s) could not be written.`] : [])],
    placeholders, stats: { planned: plan.files.length, written: written.length, images, drawn, fallback: fallback + placeholders.length, repairRounds: rounds },
  };
}
