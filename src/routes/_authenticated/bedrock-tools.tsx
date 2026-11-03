import { createFileRoute } from "@tanstack/react-router";
import { BedrockToolsPage } from "@/components/pages/bedrock-tools-page";

export const Route = createFileRoute('/_authenticated/bedrock-tools')({
  head: () => ({
    meta: [
      { title: "Bedrock Tools — Fixa" },
      { name: "description", content: "Minecraft Bedrock command helper, error fixer and pack checker." },
      { property: "og:title", content: "Bedrock Tools — Fixa" },
      { property: "og:description", content: "Write Bedrock commands, fix content-log errors and check packs before importing." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BedrockToolsPage,
});
