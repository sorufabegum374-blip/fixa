import { createFileRoute } from "@tanstack/react-router";

const TOOLS = ["weather", "wikipedia", "minecraft-server", "search"] as const;

export const Route = createFileRoute("/api/free-tools")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        let body: { tool?: string; query?: string; edition?: string };
        try { body = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
        const tool = TOOLS.find((t) => t === body.tool);
        if (!tool || typeof body.query !== "string") return Response.json({ error: "Unknown tool." }, { status: 400 });
        const { runFreeTool } = await import("@/lib/free-apis.server");
        try {
          const result = await runFreeTool(tool, body.query, body.edition === "java" ? "java" : "bedrock");
          return Response.json({ result });
        } catch (e) {
          return Response.json({ error: e instanceof Error ? e.message : "Lookup failed." }, { status: 502 });
        }
      },
    },
  },
});
