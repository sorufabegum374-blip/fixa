import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/memories/$id")({
  server: {
    handlers: {
      DELETE: async ({ request, params }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        const { deleteMemory } = await import("@/lib/nova.server");
        return deleteMemory(params.id, auth.db);
      },
    },
  },
});
