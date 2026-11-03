import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/pages/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Fixa — Intelligence, in liquid glass" },
    { name: "description", content: "Fixa brings GPT, Claude and Gemini into one premium AI space for chat, voice, images and Minecraft creation." },
    { property: "og:title", content: "Fixa — Intelligence, in liquid glass" },
    { property: "og:description", content: "Chat, voice, images and Minecraft creation with the world's best AI models — no API keys." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: LandingPage,
});
