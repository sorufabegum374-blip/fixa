// Verifies a user's saved API slot key with a cheap, read-only call to the provider.
import type { UserDb } from '@/lib/api-auth.server';

type Check = { url: string; headers: (k: string) => Record<string, string> };
const bearer = (k: string) => ({ Authorization: `Bearer ${k}` });
const CHECKS: Record<string, Check> = {
  openai: { url: 'https://api.openai.com/v1/models', headers: bearer },
  anthropic: { url: 'https://api.anthropic.com/v1/models', headers: (k) => ({ 'x-api-key': k, 'anthropic-version': '2023-06-01' }) },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai/models', headers: bearer },
  groq: { url: 'https://api.groq.com/openai/v1/models', headers: bearer },
  openrouter: { url: 'https://openrouter.ai/api/v1/key', headers: bearer },
  mistral: { url: 'https://api.mistral.ai/v1/models', headers: bearer },
  deepseek: { url: 'https://api.deepseek.com/user/balance', headers: bearer },
  xai: { url: 'https://api.x.ai/v1/models', headers: bearer },
  together: { url: 'https://api.together.xyz/v1/models', headers: bearer },
  stability: { url: 'https://api.stability.ai/v1/user/balance', headers: bearer },
  runway: { url: 'https://api.dev.runwayml.com/v1/organization', headers: (k) => ({ ...bearer(k), 'X-Runway-Version': '2024-11-06' }) },
  elevenlabs: { url: 'https://api.elevenlabs.io/v1/user/subscription', headers: (k) => ({ 'xi-api-key': k }) },
  firecrawl: { url: 'https://api.firecrawl.dev/v1/team/credit-usage', headers: bearer },
  perplexity: { url: 'https://api.perplexity.ai/models', headers: bearer },
  replicate: { url: 'https://api.replicate.com/v1/account', headers: bearer },
};
/** Slots that Fixa features actually use today. */
export const USED_SLOTS = ['openai', 'anthropic', 'gemini', 'groq', 'openrouter', 'mistral', 'deepseek', 'xai', 'together', 'stability', 'runway', 'elevenlabs'];

export async function checkSlot(slot: string, db: UserDb) {
  const check = CHECKS[slot];
  if (!check) return { ok: null, message: 'This service cannot be tested automatically yet.' };
  const { data } = await db.from('api_slots').select('api_key').eq('slot_key', slot).maybeSingle();
  const key = data?.api_key?.trim();
  if (!key) return { ok: false, message: 'No key saved.' };
  if (slot === 'gemini' && !key.startsWith('AIza')) return { ok: false, message: 'This is not a Gemini API key. Create one at Google AI Studio (it starts with "AIza").' };
  try {
    const r = await fetch(check.url, { headers: check.headers(key) });
    const body = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (r.status === 401 || r.status === 403) return { ok: false, message: 'The service rejected this key. Copy a fresh key and save it again.' };
    if (!r.ok) return { ok: false, message: `The service answered with an error (${r.status}). Try again later.` };
    if (slot === 'runway' && body?.['creditBalance'] === 0) return { ok: false, message: 'Key works, but your Runway account has 0 credits. Add credits in Runway.' };
    if (slot === 'stability' && Number(body?.['credits']) <= 0) return { ok: false, message: 'Key works, but your Stability AI account has no credits.' };
    return { ok: true, message: 'Key works.' };
  } catch {
    return { ok: false, message: 'Could not reach the service. Try again.' };
  }
}
