import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

export const LIMITS: Record<string, number> = { pack: 20, tool: 60 };

/** Verifies the bearer token and enforces a rolling 24h per-user limit for the given usage kind. */
export async function authorize(request: Request, usage: 'pack' | 'tool', label: string) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const url = process.env['SUPABASE_URL'], anon = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!token || !url || !anon) return Response.json({ error: 'Please sign in first.' }, { status: 401 });
  const db = createClient<Database>(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}`, apikey: anon } } });
  const { data } = await db.auth.getUser(token);
  if (!data.user) return Response.json({ error: 'Please sign in first.' }, { status: 401 });
  const since = new Date(Date.now() - 86400000).toISOString();
  const kinds = usage === 'pack' ? ['resource', 'behavior', 'addon', 'shader', 'script'] : ['command', 'fix'];
  const { count } = await db.from('pack_generations').select('id', { count: 'exact', head: true }).eq('user_id', data.user.id).in('kind', kinds).gte('created_at', since);
  const limit = LIMITS[usage]!;
  if ((count ?? 0) >= limit) return Response.json({ error: `Daily limit of ${limit} reached. Try again tomorrow.` }, { status: 429 });
  await db.from('pack_generations').insert({ user_id: data.user.id, kind: label });
  return { userId: data.user.id };
}

/** Lovable AI call with one retry on a lighter model when the first is rate-limited or unavailable. */
export async function ai(body: Record<string, unknown>) {
  const key = process.env['LOVABLE_API_KEY'];
  if (!key) throw Object.assign(new Error('AI is not configured.'), { status: 503 });
  let last = 500;
  for (const model of ['google/gemini-3-flash-preview', 'google/gemini-3.1-flash-lite']) {
    const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, ...body }) });
    if (res.ok) { const d = await res.json(); return d.choices[0].message.content as string; }
    last = res.status; if (res.status === 402) break;
  }
  const msg = last === 429 ? 'Too many requests, try again shortly.' : last === 402 ? 'AI credits are used up.' : 'The AI is unavailable right now.';
  throw Object.assign(new Error(msg), { status: last });
}
