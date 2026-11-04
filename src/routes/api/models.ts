import { createFileRoute } from "@tanstack/react-router";
import { MODELS, PROVIDERS } from "@/lib/ai/registry";

// Lists models and which providers have a key configured (never the keys themselves).
export const Route = createFileRoute("/api/models")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { requireUser } = await import("@/lib/api-auth.server");
        const auth = await requireUser(request);
        if (auth instanceof Response) return auth;
        const { configuredProviders, coolingDown } = await import("@/lib/ai/providers.server");
        const ready: Set<string> = configuredProviders();
        const { data: slots } = await auth.db.from("api_slots").select("slot_key, api_key");
        for (const s of slots ?? []) if (s.api_key && s.slot_key in PROVIDERS) ready.add(s.slot_key);
        const cool = coolingDown();
        return Response.json({
          providers: Object.values(PROVIDERS).map((p) => ({ id: p.id, label: p.label, free: p.free, limits: p.limits, signupUrl: p.signupUrl, secret: p.secret, configured: ready.has(p.id) })),
          models: MODELS.map((m) => ({ ...m, available: ready.has(m.provider) && !cool.has(m.id), status: !ready.has(m.provider) ? "no-key" : cool.has(m.id) ? "rate-limited" : "ready" })),
        });
      },
    },
  },
});
