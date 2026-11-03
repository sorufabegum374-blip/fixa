import { createFileRoute } from "@tanstack/react-router";
import { ImageGeneratorPage } from "@/components/pages/image-generator-page";

export const Route = createFileRoute('/_authenticated/image-generator')({
  head: () => ({
    meta: [
      { title: "Image Generator — Fixa" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Turn your ideas into images in styles from photoreal to anime with Fixa." },
      { property: "og:title", content: "Image Generator — Fixa" },
      { property: "og:description", content: "Turn your ideas into images in styles from photoreal to anime with Fixa." },
    ],
  }),
  component: ImageGeneratorPage,
});
