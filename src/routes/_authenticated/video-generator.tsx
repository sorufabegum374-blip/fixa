import { createFileRoute } from '@tanstack/react-router';
import { MediaGeneratorPage } from '@/components/pages/media-generator-page';
export const Route = createFileRoute('/_authenticated/video-generator')({
  head: () => ({ meta: [
    { title: 'Video Generator — Fixa' },
    { name: 'description', content: 'Create videos with your Runway account in Fixa.' },
    { property: 'og:title', content: 'Video Generator — Fixa' },
    { property: 'og:description', content: 'Create videos with your Runway account in Fixa.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: () => <MediaGeneratorPage kind="video" />,
});