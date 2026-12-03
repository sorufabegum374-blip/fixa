import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/slot-check")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        const body = await request.json().catch(() => null);
        if (typeof body?.slot !== "string" || !/^[a-z]{2,20}$/.test(body.slot)) return Response.json({ error: "Invalid slot." }, { status: 400 });
        const { checkSlot } = await import("@/lib/slot-check.server");
        return Response.json(await checkSlot(body.slot, auth.db), { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
