import type { UserDb } from '@/lib/api-auth.server';

const privateHeaders = { 'Cache-Control': 'no-store' };
export const mediaJson = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });

export async function mediaKey(db: UserDb, slot: 'runway' | 'elevenlabs' | 'stability') {
  const { data, error } = await db.from('api_slots').select('api_key').eq('slot_key', slot).maybeSingle();
  if (error) return mediaJson({ error: 'Could not load your saved key. Please try again.' }, 502);
  if (!data?.api_key?.trim()) return mediaJson({ error: `Save your ${slot === 'runway' ? 'Runway' : slot === 'stability' ? 'Stability AI' : 'ElevenLabs'} key in API Slots first.` }, 400);
  return data.api_key.trim();
}

export async function providerFailure(response: Response, name: string) {
  // Never echo provider payloads: they can contain request credentials or internal data.
  const text = await response.text().catch(() => '');
  const status = response.status;
  const noCredits = /credit|balance|insufficient|quota/i.test(text);
  const message = noCredits ? `Your ${name} account has no credits left. Add credits in your ${name} account, then try again.`
    : status === 401 ? `${name} rejected your key. Replace it in API Slots.`
    : status === 402 ? `${name} needs credits. Check your ${name} account balance.`
    : status === 403 ? `${name} denied this request. Check your key permissions and account access.`
    : status === 429 ? `${name} usage limit reached. Check your balance or try again later.`
    : status === 400 || status === 422 ? `${name} rejected these settings. Try a different prompt.`
    : `${name} is unavailable (${status}). Please try again.`;
  return mediaJson({ error: message, providerStatus: status }, status >= 400 && status < 500 ? status : 502);
}

export async function speech(request: Request, db: UserDb) {
  const body = await request.json().catch(() => null);
  if (typeof body?.text !== 'string' || !body.text.trim() || body.text.length > 5000) return mediaJson({ error: 'Enter between 1 and 5,000 characters.' }, 400);
  const key = await mediaKey(db, 'elevenlabs');
  if (key instanceof Response) return key;
  const voices: Record<string, string> = { george: 'JBFqnCBsd6RMkjVDRZzb', sarah: 'EXAVITQu4vr4xnSDxMaL', roger: 'CwhRBWXzGAHq8TQ4Fs17' };
  const voice = voices[body.voice ?? 'george'];
  if (!voice) return mediaJson({ error: 'Choose a supported voice.' }, 400);
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST', signal: request.signal,
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text: body.text.trim(), model_id: 'eleven_multilingual_v2' }),
  });
  if (!response.ok) return providerFailure(response, 'ElevenLabs');
  return new Response(response.body, { headers: { ...privateHeaders, 'Content-Type': 'audio/mpeg' } });
}
const STABILITY_RATIO: Record<string, string> = { square: '1:1', portrait: '9:16', landscape: '16:9' };
/** Text-to-image with the user's own Stability AI key (never the built-in AI). */
export async function stabilityImage(request: Request, db: UserDb) {
  const body = await request.json().catch(() => null);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 2000) return mediaJson({ error: 'Enter a prompt between 1 and 2,000 characters.' }, 400);
  const key = await mediaKey(db, 'stability');
  if (key instanceof Response) return key;
  const form = new FormData();
  form.append('prompt', body.style && body.style !== 'photorealistic' ? `${prompt}, ${body.style} style` : prompt);
  form.append('aspect_ratio', STABILITY_RATIO[body.size] ?? '1:1');
  form.append('output_format', 'png');
  const response = await fetch('https://api.stability.ai/v2beta/stable-image/generate/core', {
    method: 'POST', signal: request.signal, headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, body: form,
  });
  if (!response.ok) return providerFailure(response, 'Stability AI');
  const data = await response.json().catch(() => null);
  if (typeof data?.image !== 'string') return mediaJson({ error: 'Stability AI returned no image.' }, 502);
  return mediaJson({ url: `data:image/png;base64,${data.image}` });
}
