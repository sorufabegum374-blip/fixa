import { createFileRoute } from "@tanstack/react-router";
import { ChatPage } from "@/components/pages/chat-page";

export const Route = createFileRoute('/_authenticated/chat')({
  head: () => ({
    meta: [
      { title: "Chat — Nova AI" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Chat with Nova AI, your intelligent assistant that remembers what matters." },
      { property: "og:title", content: "Chat — Nova AI" },
      { property: "og:description", content: "Chat with Nova AI, your intelligent assistant that remembers what matters." },
    ],
  }),
  component: ChatPage,
});
