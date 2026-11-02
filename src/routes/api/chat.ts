import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        let body;
        try { body = await request.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
        const { chat } = await import("@/lib/nova.server");
        return chat(body, auth.db, undefined, request.signal);
      },
    },
  },
});
