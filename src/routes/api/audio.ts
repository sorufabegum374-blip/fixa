import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/audio')({
  server: { handlers: { POST: async ({ request }) => {
    const { requireUser } = await import('@/lib/api-auth.server');
    const auth = await requireUser(request);
    if (auth instanceof Response) return auth;
    const { speech, mediaJson } = await import('@/lib/media.server');
    try { return await speech(request, auth.db); }
    catch { return mediaJson({ error: 'Audio generation could not connect. Please try again.' }, 502); }
  } } },
});