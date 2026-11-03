import { createFileRoute } from "@tanstack/react-router";
import { PackCreatorPage } from "@/components/pages/pack-creator-page";

export const Route = createFileRoute('/_authenticated/pack-creator')({
  head: () => ({
    meta: [
      { title: "Pack Creator — Fixa" },
      { name: "description", content: "Create Minecraft Bedrock resource packs, behavior packs, add-ons and shaders with AI." },
      { property: "og:title", content: "Pack Creator — Fixa" },
      { property: "og:description", content: "Create Minecraft Bedrock resource packs, behavior packs, add-ons and shaders with AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PackCreatorPage,
});
