import { createFileRoute } from "@tanstack/react-router";
import { VoicePage } from "@/components/pages/voice-page";

export const Route = createFileRoute('/_authenticated/voice')({
  head: () => ({
    meta: [
      { title: "Voice Chat — Fixa" },
      { name: "description", content: "Have a live spoken conversation with Fixa." },
      { property: "og:title", content: "Voice Chat — Fixa" },
      { property: "og:description", content: "Have a live spoken conversation with Fixa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VoicePage,
});
