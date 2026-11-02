import { createFileRoute } from "@tanstack/react-router";
import { VoicePage } from "@/components/pages/voice-page";

export const Route = createFileRoute('/_authenticated/voice')({
  head: () => ({
    meta: [
      { title: "Voice Chat — Nova AI" },
      { name: "description", content: "Have a live spoken conversation with Nova AI." },
      { property: "og:title", content: "Voice Chat — Nova AI" },
      { property: "og:description", content: "Have a live spoken conversation with Nova AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VoicePage,
});
