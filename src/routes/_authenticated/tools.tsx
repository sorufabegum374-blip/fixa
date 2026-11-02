import { createFileRoute } from "@tanstack/react-router";
import { ToolsPage } from "@/components/pages/tools-page";

export const Route = createFileRoute('/_authenticated/tools')({
  head: () => ({
    meta: [
      { title: "AI Tools — Nova AI" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Explore Nova AI's suite of chat, image, and productivity tools." },
      { property: "og:title", content: "AI Tools — Nova AI" },
      { property: "og:description", content: "Explore Nova AI's suite of chat, image, and productivity tools." },
    ],
  }),
  component: ToolsPage,
});
