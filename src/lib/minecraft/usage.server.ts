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
  const kinds = usage === 'pack' ? ['resource', 'behavior', 'addon', 'shader', 'script', 'java'] : ['command', 'fix'];
  const { count } = await db.from('pack_generations').select('id', { count: 'exact', head: true }).eq('user_id', data.user.id).in('kind', kinds).gte('created_at', since);
  const limit = LIMITS[usage]!;
  if ((count ?? 0) >= limit) return Response.json({ error: `Daily limit of ${limit} reached. Try again tomorrow.` }, { status: 429 });
  await db.from('pack_generations').insert({ user_id: data.user.id, kind: label });
  return { userId: data.user.id };
}

/** Staged generation: signs the user in and caps follow-up stage calls (the pack itself is counted once, at the plan stage). */
export const STAGE_LIMIT = 600;
export async function stageGuard(request: Request) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const url = process.env['SUPABASE_URL'], anon = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!token || !url || !anon) return Response.json({ error: 'Please sign in first.' }, { status: 401 });
  const db = createClient<Database>(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}`, apikey: anon } } });
  const { data } = await db.auth.getUser(token);
  if (!data.user) return Response.json({ error: 'Please sign in first.' }, { status: 401 });
  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await db.from('pack_generations').select('id', { count: 'exact', head: true }).eq('user_id', data.user.id).eq('kind', 'stage').gte('created_at', since);
  if ((count ?? 0) >= STAGE_LIMIT) return Response.json({ error: 'Daily generation budget reached. Try again tomorrow.' }, { status: 429 });
  await db.from('pack_generations').insert({ user_id: data.user.id, kind: 'stage' });
  return { userId: data.user.id };
}

const AUTO_CHAIN = ['google/gemini-3-flash-preview', 'google/gemini-3.1-flash-lite'];
/** Output budget for Claude pack generation (the Messages API requires one). */
const CLAUDE_PACK_MAX_TOKENS = 64000;
type BuiltInClaude = 'anthropic/claude-sonnet-5' | 'anthropic/claude-haiku-4-5' | 'anthropic/claude-opus-5-5';

function failure(status: number) {
  const msg = status === 429 ? 'Too many requests, try again shortly.' : status === 402 ? 'AI credits are used up.' : 'The AI is unavailable right now.';
  return Object.assign(new Error(msg), { status });
}

/** Claude via the Messages API; system/user turns and the JSON schema are converted from the chat-style body. */
async function claude(model: BuiltInClaude, body: Record<string, unknown>) {
  const { streamMessage, GatewayError } = await import('@lovable.dev/ai-gateway');
  const { toAnthropic, applyAnthropicEvent, newStreamState } = await import('@/lib/ai/anthropic');
  const { system, messages } = toAnthropic((body['messages'] as Record<string, unknown>[]) ?? []);
  const fmt = body['response_format'] as { json_schema?: { schema?: Record<string, unknown> } } | undefined;
  const schema = fmt?.json_schema?.schema;
  const state = newStreamState();
  try {
    const stream = await streamMessage({
      model,
      max_tokens: CLAUDE_PACK_MAX_TOKENS,
      ...(system ? { system } : {}),
      messages: messages as never,
      ...(schema ? { output_config: { format: { type: 'json_schema' as const, schema } } } : {}),
    });
    for await (const ev of stream) { applyAnthropicEvent(state, ev, () => {}); if (state.done) break; }
  } catch (e) {
    throw failure(e instanceof GatewayError ? (e.httpStatus ?? 502) : 502);
  }
  return state.text;
}

async function chat(key: string, model: string, body: Record<string, unknown>) {
  const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, ...body }) });
  if (res.ok) { const d = await res.json(); return { text: d.choices[0].message.content as string, status: 200 }; }
  return { text: '', status: res.status };
}

/**
 * Lovable AI call. With no model (Auto) it retries once on a lighter Gemini model when the
 * first is rate-limited or unavailable; a model the user picked is used on its own, never swapped.
 */
export async function ai(body: Record<string, unknown>, model?: string) {
  const key = process.env['LOVABLE_API_KEY'];
  if (!key) throw Object.assign(new Error('AI is not configured.'), { status: 503 });
  if (model?.startsWith('anthropic/')) return claude(model as BuiltInClaude, body);
  let last = 500;
  for (const m of model ? [model] : AUTO_CHAIN) {
    const r = await chat(key, m, body);
    if (r.status === 200) return r.text;
    last = r.status; if (last === 402) break;
  }
  throw failure(last);
}
