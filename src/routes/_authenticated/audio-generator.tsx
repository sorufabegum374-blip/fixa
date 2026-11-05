import { createFileRoute } from '@tanstack/react-router';
import { MediaGeneratorPage } from '@/components/pages/media-generator-page';
export const Route = createFileRoute('/_authenticated/audio-generator')({
  head: () => ({ meta: [
    { title: 'Audio Generator — Fixa' },
    { name: 'description', content: 'Create spoken audio with your ElevenLabs account in Fixa.' },
    { property: 'og:title', content: 'Audio Generator — Fixa' },
    { property: 'og:description', content: 'Create spoken audio with your ElevenLabs account in Fixa.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: () => <MediaGeneratorPage kind="audio" />,
});