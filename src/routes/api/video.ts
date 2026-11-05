import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/video')({
  server: { handlers: { POST: async ({ request }) => {
    const { requireUser } = await import('@/lib/api-auth.server');
    const auth = await requireUser(request);
    if (auth instanceof Response) return auth;
    const { video } = await import('@/lib/video.server');
    try { return await video(request, auth.db, auth.userId); }
    catch { return Response.json({ error: 'Video generation could not connect. Please try again.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } }); }
  } } },
});