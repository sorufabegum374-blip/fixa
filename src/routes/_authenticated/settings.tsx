import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/pages/settings-page";

export const Route = createFileRoute('/_authenticated/settings')({
  head: () => ({
    meta: [
      { title: "Settings — Fixa" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Manage your Fixa profile, preferences, and saved memories." },
      { property: "og:title", content: "Settings — Fixa" },
      { property: "og:description", content: "Manage your Fixa profile, preferences, and saved memories." },
    ],
  }),
  component: SettingsPage,
});
