import { createFileRoute } from "@tanstack/react-router";
import { finalizePack, normalizeVersion, type PackFile } from "@/lib/minecraft/pack";
import { promptGuide } from "@/lib/minecraft/registry";
import { AUTO_MODEL, packModel } from "@/lib/ai/registry";
import { addMissingTextures, pinScriptVersions, validatePack } from "@/lib/minecraft/validate";

const KINDS = ["resource", "behavior", "addon", "shader", "script"] as const;
type Kind = (typeof KINDS)[number];

const GUIDE: Record<Kind, string> = {
  resource: "a Bedrock RESOURCE pack (folder 'RP/'): manifest.json with a 'resources' module, plus textures/item_texture.json or terrain_texture.json, texts/en_US.lang, models or sounds as needed.",
  behavior: "a Bedrock BEHAVIOR pack (folder 'BP/'): manifest.json with a 'data' module, plus entities/, items/, blocks/, recipes/, loot_tables/ or functions/ as needed.",
  addon: "a full Bedrock ADD-ON with both 'BP/' and 'RP/' folders, each with its own manifest.json. Include matching server and client definitions (BP/entities + RP/entity, BP/items + RP/textures/item_texture.json, BP/blocks + RP/textures/terrain_texture.json and RP/blocks.json), recipes, loot tables, texts/en_US.lang. Custom weapons/tools/armor use item components (minecraft:damage, minecraft:durability, minecraft:wearable, minecraft:repairable).",
  shader: "a Bedrock SHADER-style RESOURCE pack (folder 'RP/') using only supported RenderDragon techniques: fogs/*.json and, when allowed, Vibrant Visuals files (atmospherics/atmospherics.json, lighting/global.json, color_grading/color_grading.json, pbr/global.json, water/water.json, textures/*.texture_set.json) with manifest capabilities ['pbr']. Never output .material.bin or GLSL. README.md must explain Java shaders are not supported.",
  script: "a Bedrock SCRIPT API behavior pack (folder 'BP/'): manifest.json with a 'data' module and a 'script' module (language javascript, entry scripts/main.js) plus dependencies on @minecraft/server (and @minecraft/server-ui if forms are used), and scripts/main.js using only stable APIs for that version.",
};

const SCHEMA = { type: "object", additionalProperties: false, required: ["name", "description", "files"], properties: { name: { type: "string" }, description: { type: "string" }, files: { type: "array", items: { type: "object", additionalProperties: false, required: ["path", "content"], properties: { path: { type: "string" }, content: { type: "string" } } } } } };
const FILES_SCHEMA = { type: "object", additionalProperties: false, required: ["files"], properties: { files: SCHEMA.properties.files } };

export const Route = createFileRoute("/api/pack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { kind?: string; idea?: string; version?: string; model?: string };
        try { body = await request.clone().json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
        const kind = KINDS.find((k) => k === body.kind);
        const idea = body.idea?.trim().slice(0, 1500);
        if (!kind || !idea) return Response.json({ error: "Choose a pack type and describe your idea." }, { status: 400 });
        const chosen = body.model && body.model !== AUTO_MODEL ? packModel(body.model) : undefined;
        if (body.model && body.model !== AUTO_MODEL && !chosen) return Response.json({ error: "Unknown AI model. Pick another model or Auto." }, { status: 400 });
        const model = chosen?.model;
        const { authorize, ai } = await import("@/lib/minecraft/usage.server");
        const auth = await authorize(request, "pack", kind);
        if (auth instanceof Response) return auth;
        const engine = normalizeVersion(body.version);
        try {
          // 1. Plan + generate
          const pack = JSON.parse(await ai({
            response_format: { type: "json_schema", json_schema: { name: "pack", strict: true, schema: SCHEMA } },
            messages: [
              { role: "system", content: `You are an expert Minecraft Bedrock add-on developer. First plan every block, item, entity, recipe and asset the idea needs, then produce ${GUIDE[kind]} Target Bedrock ${engine.join(".")}. ${promptGuide(engine)}Valid JSON only (no comments), namespaced identifiers like 'nova:<name>'. Reference textures as 'textures/...' paths without extension; do not output PNG data (placeholders are generated). Always include README.md explaining the pack and how to install it. Paths use forward slashes.` },
              { role: "user", content: idea },
            ],
          }, model));
          // 2. Server-controlled manifests, scripts, assets
          let files: PackFile[] = finalizePack(pack.files, engine).files;
          pinScriptVersions(files, engine);
          // 3. Validate, then one AI repair pass for broken files
          let report = validatePack(files, engine, kind);
          const broken = files.filter((f) => report.errors.some((e) => e.startsWith(f.path)) && !f.path.endsWith("manifest.json"));
          if (broken.length) {
            try {
              const fixed = JSON.parse(await ai({ response_format: { type: "json_schema", json_schema: { name: "fix", strict: true, schema: FILES_SCHEMA } }, messages: [{ role: "system", content: `Fix these Minecraft Bedrock ${engine.join(".")} files. Errors: ${report.errors.join(" ")} Return the corrected files with the same paths.` }, { role: "user", content: JSON.stringify(broken) }] }, model));
              for (const f of fixed.files as PackFile[]) { const t = files.find((x) => x.path === f.path); if (t) t.content = f.content; }
              report = validatePack(files, engine, kind);
            } catch { /* keep original report */ }
          }
          const added = addMissingTextures(files);
          report = validatePack(files, engine, kind);
          files = files.filter((f) => !f.path.endsWith(".material.bin"));
          return Response.json({ pack: { ...pack, files }, kind, model: chosen?.id ?? AUTO_MODEL, errors: report.errors, warnings: report.warnings, placeholders: added });
        } catch (e) {
          const status = (e as { status?: number }).status ?? 502;
          return Response.json({ error: e instanceof Error && status !== 502 ? e.message : "The AI returned an unreadable pack. Please try again." }, { status });
        }
      },
    },
  },
});
