import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: 'Fixa — Chat and Minecraft Bedrock Research' },
    { name: 'description', content: 'Chat with Fixa and explore source-backed Minecraft Bedrock knowledge.' },
    { property: 'og:title', content: 'Fixa — Chat and Minecraft Bedrock Research' },
    { property: 'og:description', content: 'Chat with Fixa and explore source-backed Minecraft Bedrock knowledge.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  beforeLoad: () => {
    throw redirect({ to: "/chat" });
  },
});
