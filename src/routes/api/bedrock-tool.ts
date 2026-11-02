import { createFileRoute } from "@tanstack/react-router";
import { normalizeVersion, type PackFile } from "@/lib/minecraft/pack";
import { compatibilityNotes } from "@/lib/minecraft/registry";
import { validatePack } from "@/lib/minecraft/validate";

const PROMPTS = {
  command: "You are a Minecraft Bedrock command expert. Write or explain the requested command(s) using exact Bedrock syntax (not Java). Give the command in a code block, explain each part briefly, and mention if it needs cheats, a command block, or a specific version.",
  fix: "You are a Minecraft Bedrock add-on debugger. Diagnose the content-log error or broken file the user gives you. Explain the cause in plain words, then give the corrected file or lines in code blocks. Never invent APIs; say when something is unsupported in that version.",
};

export const Route = createFileRoute("/api/bedrock-tool")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { mode?: string; text?: string; version?: string; files?: PackFile[] };
        try { body = await request.clone().json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
        const engine = normalizeVersion(body.version);
        // Free static check of an uploaded pack: no AI, no sign-in needed.
        if (body.mode === "check") {
          const files = (Array.isArray(body.files) ? body.files : []).filter((f) => typeof f?.path === "string" && typeof f?.content === "string").slice(0, 400);
          return Response.json(validatePack(files, engine));
        }
        const mode = body.mode === "command" || body.mode === "fix" ? body.mode : null;
        const text = body.text?.trim().slice(0, 12000);
        if (!mode || !text) return Response.json({ error: "Describe what you need." }, { status: 400 });
        const { authorize, ai } = await import("@/lib/minecraft/usage.server");
        const auth = await authorize(request, "tool", mode);
        if (auth instanceof Response) return auth;
        try {
          const reply = await ai({ messages: [{ role: "system", content: `${PROMPTS[mode]} Target Bedrock ${engine.join(".")}. ${compatibilityNotes(engine, "").join(" ")}` }, { role: "user", content: text }] });
          return Response.json({ reply });
        } catch (e) {
          return Response.json({ error: e instanceof Error ? e.message : "AI failed." }, { status: (e as { status?: number }).status ?? 500 });
        }
      },
    },
  },
});
