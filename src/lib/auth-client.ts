import { supabase } from "@/integrations/supabase/client";

/** Authorization header for the signed-in user's /api calls. */
export async function authHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

/** Accept only same-origin relative paths as post-login destinations. */
export function safeRedirect(value: unknown, fallback = "/chat"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/^\/(login|signup|forgot-password|reset-password)\b/.test(value)) return fallback;
  return value;
}
