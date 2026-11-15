// Shared (browser + server) pipeline definitions: pack kinds, requirements, prompts, schemas and helpers.
import { normalizeVersion, safePath, type PackFile } from './pack';
import { VV_FORMAT_GUIDE, vvGuideFor } from './vv-format-guide';
import { promptGuide } from './registry';
import { JAVA_PROGRAMS, javaRequiredPaths } from './java-shader';
import type { ImageJob } from './image-engine';

export const KINDS = ['resource', 'behavior', 'addon', 'shader', 'script', 'java'] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (k: unknown): k is Kind => (KINDS as readonly unknown[]).includes(k);
export interface Plan { name: string; summary: string; contract: string; files: { path: string; purpose: string }[] }

export const GUIDE: Record<Kind, string> = {
  resource: "a Bedrock RESOURCE pack (folder 'RP/'): manifest.json with a 'resources' module, textures/item_texture.json or terrain_texture.json, texts/en_US.lang, models, sounds, UI or particles as needed.",
  behavior: "a Bedrock BEHAVIOR pack (folder 'BP/'): manifest.json with a 'data' module, plus entities/, items/, blocks/, recipes/, loot_tables/, spawn_rules/, trading/ or functions/ as needed.",
  addon: "a full Bedrock ADD-ON with both 'BP/' and 'RP/' folders, each with its own manifest.json. Matching server and client definitions (BP/entities + RP/entity + RP/models/entity + RP/animations + RP/animation_controllers + RP/render_controllers, BP/items + RP/textures/item_texture.json, BP/blocks + RP/textures/terrain_texture.json + RP/blocks.json), recipes, loot tables, spawn rules, texts/en_US.lang. Custom weapons/tools/armor use item components (minecraft:damage, minecraft:durability, minecraft:wearable, minecraft:repairable).",
  shader: "a Bedrock SHADER-style RESOURCE pack (folder 'RP/') using only supported RenderDragon techniques: fogs/*.json and, when allowed, Vibrant Visuals files (atmospherics/atmospherics.json, lighting/global.json, color_grading/color_grading.json, pbr/global.json, water/water.json) with manifest capabilities ['pbr']. The manifest MUST declare capabilities ['pbr'] and min_engine_version 1.21.120 or higher. Every Vibrant Visuals JSON defines a namespaced identifier (for example 'nova:default_atmospherics'). Add End and Nether variants (atmospherics/end.json, atmospherics/nether.json, color_grading/end.json, color_grading/nether.json, lighting/end.json, lighting/nether.json) and connect them to those biomes with biomes/*.client_biome.json components minecraft:atmosphere_identifier, minecraft:color_grading_identifier and minecraft:lighting_identifier (each holds {\"atmosphere_identifier\": \"nova:...\"} style keys). Never output .material.bin or GLSL. README.md must explain Java shaders are a separate pack type.",
  script: "a Bedrock SCRIPT API behavior pack (folder 'BP/'): manifest.json with 'data' and 'script' modules (language javascript, entry scripts/main.js), dependencies on @minecraft/server (and @minecraft/server-ui if forms are used), and scripts split into modules (scripts/main.js plus helpers) using only stable APIs for that version.",
  java: "a complete Minecraft JAVA EDITION SHADER PACK for Iris and OptiFine (zip root: pack.mcmeta, README.md, shaders/...). Write real, compiling GLSL: start every program with #version 120 (or '#version 330 compatibility'); every .vsh/.fsh has void main(); varyings written by the .vsh must be declared identically in the .fsh; uniforms use their official types (sunPosition vec3, gbufferModelView mat4, frameTimeCounter float, viewWidth float, colortex0 sampler2D...). gbuffers_* fragment shaders that write colortex1+ need a /* DRAWBUFFERS:012 */ comment. Cover the full pipeline: shadow map with soft PCF shadows, terrain with foliage wind sway (mc_Entity), animated water with fresnel + reflections + foam, sky gradient with sun/moon glow, volumetric-style distance fog, bloom (composite/composite1), ACES tonemapping, colour grading, vignette in final. Expose options as '#define' toggles/sliders documented in shaders.properties (screen/sliders) and shaders/lang/en_US.lang. No placeholders, no TODOs, no pseudo-code.",
};

const BEDROCK_BASE = ['README.md'];
export function requiredPaths(kind: Kind): string[] {
  if (kind === 'java') return javaRequiredPaths();
  if (kind === 'addon') return ['BP/manifest.json', 'RP/manifest.json', ...BEDROCK_BASE];
  if (kind === 'resource' || kind === 'shader') return ['RP/manifest.json', ...BEDROCK_BASE];
  if (kind === 'script') return ['BP/manifest.json', 'BP/scripts/main.js', ...BEDROCK_BASE];
  return ['BP/manifest.json', ...BEDROCK_BASE];
}

export const REQUIREMENTS: Record<Kind, string> = {
  java: `The plan MUST contain (at least 32 files): pack.mcmeta, README.md, shaders/shaders.properties, shaders/lang/en_US.lang and a .vsh + .fsh pair for EACH of: ${JAVA_PROGRAMS.join(', ')}. Add shaders/lib/*.glsl helper files (noise, tonemap, shadow, water) only if the programs #include them with a valid path; otherwise keep each program standalone. 'contract' must define the shared colortex buffer layout, the #define option names and the varying names/types every program must agree on.`,
  addon: "The plan MUST be rich (at least 28 files): BP+RP manifests, 3+ custom mobs (BP/entities, RP/entity, RP/models/entity geometry, RP/animations, RP/animation_controllers, RP/render_controllers, BP/spawn_rules, BP/loot_tables), 5+ items (weapons/tools/armor/food), 3+ blocks, 5+ recipes, RP/textures/item_texture.json, RP/textures/terrain_texture.json, RP/blocks.json, BP+RP texts/en_US.lang, README.md. List every texture path inside the texture json files. 'contract' defines the namespace and every identifier.",
  script: "The plan MUST contain at least 12 files: BP/manifest.json, BP/scripts/main.js plus 5+ feature modules, BP/texts/en_US.lang, items/entities/functions the scripts depend on, README.md. 'contract' lists module exports and shared identifiers.",
  behavior: "The plan MUST contain at least 16 files covering everything the idea needs (entities, items, blocks, recipes, loot tables, spawn rules, functions, texts, README.md). 'contract' defines the namespace and identifiers.",
  resource: "The plan MUST contain at least 14 files covering everything the idea needs (manifest, texture atlases, lang, models/sounds/UI/particles as relevant, README.md). 'contract' defines naming.",
  shader: "The plan MUST contain at least 14 files: RP/manifest.json, fogs/*.json for every biome family, and (when allowed) atmospherics, lighting, color_grading, pbr and water files with End/Nether variants and the client_biome files that connect them, plus README.md. 'contract' defines the shared mood/colour palette. Java shaders are a separate pack type." + '\n\n' + VV_FORMAT_GUIDE,
};

export function systemPrompt(kind: Kind, version: string) {
  if (kind === 'java') return `You are a senior real-time-graphics engineer who writes Iris/OptiFine shader packs. Target Minecraft Java ${version}. Produce ${GUIDE.java} Output valid, complete code only.`;
  const engine = normalizeVersion(version);
  return `You are an expert Minecraft Bedrock add-on developer. Produce ${GUIDE[kind]} Target Bedrock ${engine.join('.')}. ${promptGuide(engine)}Valid JSON only (no comments), namespaced identifiers like 'nova:<n>'. Reference textures as 'textures/...' paths without extension; never output PNG data (an image engine draws them). Paths use forward slashes.`;
}

const STR = { type: 'string' } as const;
export const PLAN_SCHEMA = { type: 'object', additionalProperties: false, required: ['name', 'summary', 'contract', 'files'], properties: { name: STR, summary: STR, contract: STR, files: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['path', 'purpose'], properties: { path: STR, purpose: STR } } } } };
export const FILES_SCHEMA = { type: 'object', additionalProperties: false, required: ['files'], properties: { files: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['path', 'content'], properties: { path: STR, content: STR } } } } };
export const IMAGES_SCHEMA = { type: 'object', additionalProperties: false, required: ['images'], properties: { images: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['path', 'palette', 'rows'], properties: { path: STR, palette: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'color'], properties: { key: STR, color: STR } } }, rows: { type: 'array', items: STR } } } } } };

/** Reference notes learned from packs the user imported. Optional; empty text adds nothing to the prompt. */
export const knowledgeBlock = (k?: string) => (k?.trim() ? `\n\nREFERENCE KNOWLEDGE (learned from packs the user imported). Use it for architecture, file layout, JSON shapes and API usage. Never copy names, text, textures or code from it:\n${k.trim().slice(0, 9000)}\n` : '');
export const planPrompt = (kind: Kind, knowledge?: string) => `Plan the pack before writing it. Return ONLY JSON {"name","summary","contract","files":[{"path","purpose"}]}. ${REQUIREMENTS[kind]} Never list .png files.${knowledgeBlock(knowledge)} The user's idea follows.`;
export const filesPrompt = (plan: Plan, paths: string[], knowledge?: string) => `Pack plan: ${plan.name} — ${plan.summary}\nShared contract (every file MUST follow it exactly):\n${plan.contract}\nAll planned files:\n${plan.files.map((f) => `- ${f.path}: ${f.purpose}`).join('\n')}${knowledgeBlock(knowledge)}${vvGuideFor(paths)}\n\nWrite COMPLETE, final, working content for exactly these files: ${JSON.stringify(paths)}. Be thorough and detailed, never a stub. Return ONLY JSON {"files":[{"path","content"}]}.`;
export const fixPrompt = (errors: string[]) => `Fix these Minecraft files so every error below disappears without removing features. Errors:\n${errors.join('\n')}\nReturn ONLY JSON {"files":[{"path","content"}]} with the corrected files and the SAME paths.`;
export const imagesPrompt = (jobs: ImageJob[]) => `Draw ${jobs.length} Minecraft-style pixel-art images. For each give "path" (copy exactly), "palette" (array of {"key": ONE character, "color": "#rrggbb"}; the character "." is always transparent and needs no entry) and "rows" (exactly N strings of exactly N characters, where N is that image's "size" using only palette keys or "."). Use 5-9 shaded colours, a darker 1px outline, a light source from the top-left and a clear silhouette. Items/icons are centred on a transparent background; blocks fill the whole tile and tile seamlessly.\nImages: ${JSON.stringify(jobs.map((j) => ({ path: j.path, size: j.size, description: j.desc })))}`;

export const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

/** Cleans an AI plan and guarantees the required files are in it, whatever the model forgot. */
export function normalizePlan(raw: Partial<Plan> | null | undefined, kind: Kind): Plan {
  const seen = new Map<string, string>();
  for (const f of raw?.files ?? []) { const p = safePath(String(f?.path ?? '')); if (p && !/\.png$/i.test(p) && !seen.has(p)) seen.set(p, String(f?.purpose ?? '').slice(0, 300)); }
  for (const p of requiredPaths(kind)) if (!seen.has(p)) seen.set(p, 'Required by the pack format.');
  return { name: String(raw?.name || 'Fixa Pack').slice(0, 80), summary: String(raw?.summary ?? '').slice(0, 500), contract: String(raw?.contract ?? '').slice(0, 4000), files: [...seen].slice(0, 70).map(([path, purpose]) => ({ path, purpose })) };
}
export const missingFromPlan = (plan: Plan, files: PackFile[]) => plan.files.map((f) => f.path).filter((p) => !files.some((f) => f.path === p));

/** Lists every image the pack needs: pack icon(s) plus each texture its JSON files reference. */
export function collectImageJobs(files: PackFile[], kind: Kind, name: string, idea: string): ImageJob[] {
  const jobs: ImageJob[] = [], have = new Set(files.map((f) => f.path));
  const icon = (path: string): ImageJob => ({ path, desc: `square logo/icon for the Minecraft pack "${name}": ${idea.slice(0, 200)}`, size: 32, style: 'icon', out: 256 });
  if (kind === 'java') { if (!have.has('pack.png')) jobs.push(icon('pack.png')); return jobs; }
  const roots = [...new Set(files.filter((f) => f.path.split('/').pop() === 'manifest.json').map((f) => (f.path.includes('/') ? f.path.split('/')[0] + '/' : '')))];
  for (const r of roots) if (!have.has(r + 'pack_icon.png')) jobs.push(icon(r + 'pack_icon.png'));
  const refs = new Map<string, true>();
  for (const f of files) {
    if (!f.path.endsWith('.json')) continue; let j: any; try { j = JSON.parse(f.content); } catch { continue; }
    const r = f.path.includes('/') ? f.path.split('/')[0] + '/' : '', add = (t: unknown) => { if (typeof t === 'string' && t.startsWith('textures/')) refs.set(r + t + '.png', true); };
    if (/item_texture\.json$|terrain_texture\.json$/.test(f.path)) for (const v of Object.values(j.texture_data ?? {}) as any[]) { const t = v?.textures; (Array.isArray(t) ? t : [t]).forEach((x: any) => add(typeof x === 'object' ? x?.path : x)); }
    const d = j['minecraft:client_entity']?.description ?? j['minecraft:attachable']?.description;
    if (d?.textures) Object.values(d.textures).forEach(add);
  }
  for (const path of refs.keys()) {
    if (have.has(path)) continue;
    const base = path.split('/').pop()!.replace('.png', '').replace(/[_-]+/g, ' ');
    if (path.includes('/entity/') || path.includes('/models/')) jobs.push({ path, desc: base, size: 64, style: 'entity', proc: true });
    else if (path.includes('/blocks/')) jobs.push({ path, desc: `${base} block for: ${idea.slice(0, 120)}`, size: 16, style: 'block' });
    else jobs.push({ path, desc: `${base} item for: ${idea.slice(0, 120)}`, size: 16, style: 'item' });
  }
  return jobs;
}
