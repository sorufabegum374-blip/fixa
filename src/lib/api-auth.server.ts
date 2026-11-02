import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type UserDb = import("@supabase/supabase-js").SupabaseClient<Database>;

/** Verifies the bearer token on an /api request. Returns a user-scoped (RLS) client or a 401 Response. */
export async function requireUser(request: Request): Promise<{ userId: string; db: UserDb } | Response> {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || !url || !key) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}`, apikey: key } },
  });
  const { data } = await db.auth.getUser(token);
  if (!data.user) return Response.json({ error: "Your session expired. Please sign in again." }, { status: 401 });
  return { userId: data.user.id, db };
}
