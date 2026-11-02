import { createFileRoute } from "@tanstack/react-router";
import { ImageGeneratorPage } from "@/components/pages/image-generator-page";

export const Route = createFileRoute('/_authenticated/image-generator')({
  head: () => ({
    meta: [
      { title: "Image Generator — Nova AI" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Turn your ideas into images in styles from photoreal to anime with Nova AI." },
      { property: "og:title", content: "Image Generator — Nova AI" },
      { property: "og:description", content: "Turn your ideas into images in styles from photoreal to anime with Nova AI." },
    ],
  }),
  component: ImageGeneratorPage,
});
