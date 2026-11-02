import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/memories")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        const { listMemories } = await import("@/lib/nova.server");
        return listMemories(auth.db);
      },
      POST: async ({ request }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        const { createMemory } = await import("@/lib/nova.server");
        return createMemory(request, auth.db);
      },
    },
  },
});
