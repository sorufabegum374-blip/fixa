import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: 'Nova AI — Chat and Minecraft Bedrock Research' },
    { name: 'description', content: 'Chat with Nova AI and explore source-backed Minecraft Bedrock knowledge.' },
    { property: 'og:title', content: 'Nova AI — Chat and Minecraft Bedrock Research' },
    { property: 'og:description', content: 'Chat with Nova AI and explore source-backed Minecraft Bedrock knowledge.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  beforeLoad: () => {
    throw redirect({ to: "/chat" });
  },
});
