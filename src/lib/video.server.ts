import type { UserDb } from '@/lib/api-auth.server';
import { mediaKey, mediaJson, providerFailure } from './media.server';

async function taskProof(id: string, userId: string, key: string) {
  const encoder = new TextEncoder();
  const secret = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', secret, encoder.encode(`${userId}:${id}`));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function video(request: Request, db: UserDb, userId: string) {
  const body = await request.json().catch(() => null);
  if (!body) return mediaJson({ error: 'Invalid request.' }, 400);
  const key = await mediaKey(db, 'runway');
  if (key instanceof Response) return key;
  const headers = { Authorization: `Bearer ${key}`, 'X-Runway-Version': '2024-11-06', 'Content-Type': 'application/json' };
  if (body.action === 'status') {
    if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.proof !== 'string' || body.proof !== await taskProof(body.id, userId, key)) return mediaJson({ error: 'This video task is not available to your account.' }, 403);
    const response = await fetch(`https://api.dev.runwayml.com/v1/tasks/${body.id}`, { headers, signal: request.signal });
    if (!response.ok) return providerFailure(response, 'Runway');
    const data = await response.json();
    return mediaJson({ status: data.status, url: data.status === 'SUCCEEDED' ? data.output?.[0] : undefined, error: data.status === 'FAILED' ? 'Runway could not generate this video. Check your Runway task history for details.' : undefined });
  }
  if (body.action !== 'generate' || typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 1000) return mediaJson({ error: 'Enter a prompt between 1 and 1,000 characters.' }, 400);
  if (!['1280:720', '720:1280'].includes(body.ratio) || ![5, 10].includes(body.duration)) return mediaJson({ error: 'Choose a supported video ratio and duration.' }, 400);
  const response = await fetch('https://api.dev.runwayml.com/v1/text_to_video', {
    method: 'POST', headers, signal: request.signal,
    body: JSON.stringify({ model: 'gen4.5', promptText: body.prompt.trim(), ratio: body.ratio, duration: body.duration }),
  });
  if (!response.ok) return providerFailure(response, 'Runway');
  const data = await response.json();
  if (typeof data.id !== 'string') return mediaJson({ error: 'Runway returned no video task.' }, 502);
  return mediaJson({ id: data.id, proof: await taskProof(data.id, userId, key) });
}