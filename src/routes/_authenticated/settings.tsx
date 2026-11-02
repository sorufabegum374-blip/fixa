import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/pages/settings-page";

export const Route = createFileRoute('/_authenticated/settings')({
  head: () => ({
    meta: [
      { title: "Settings — Nova AI" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Manage your Nova AI profile, preferences, and saved memories." },
      { property: "og:title", content: "Settings — Nova AI" },
      { property: "og:description", content: "Manage your Nova AI profile, preferences, and saved memories." },
    ],
  }),
  component: SettingsPage,
});
