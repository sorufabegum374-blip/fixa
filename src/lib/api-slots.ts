export type SlotCategory = "Chat" | "Image" | "Video" | "Voice & Audio" | "Search & Tools";

export interface ApiSlot {
  key: string;
  name: string;
  category: SlotCategory;
  hint: string;
  docs: string;
}

export const API_SLOTS: ApiSlot[] = [
  // Chat
  { key: "openai", name: "OpenAI", category: "Chat", hint: "sk-…", docs: "https://platform.openai.com/api-keys" },
  { key: "anthropic", name: "Anthropic Claude", category: "Chat", hint: "sk-ant-…", docs: "https://console.anthropic.com/settings/keys" },
  { key: "gemini", name: "Google Gemini", category: "Chat", hint: "AIza…", docs: "https://aistudio.google.com/apikey" },
  { key: "groq", name: "Groq", category: "Chat", hint: "gsk_…", docs: "https://console.groq.com/keys" },
  { key: "openrouter", name: "OpenRouter", category: "Chat", hint: "sk-or-…", docs: "https://openrouter.ai/keys" },
  { key: "mistral", name: "Mistral", category: "Chat", hint: "API key", docs: "https://console.mistral.ai/api-keys" },
  { key: "deepseek", name: "DeepSeek", category: "Chat", hint: "sk-…", docs: "https://platform.deepseek.com/api_keys" },
  { key: "xai", name: "xAI Grok", category: "Chat", hint: "xai-…", docs: "https://console.x.ai" },
  { key: "together", name: "Together AI", category: "Chat", hint: "API key", docs: "https://api.together.ai/settings/api-keys" },
  // Image
  { key: "stability", name: "Stability AI", category: "Image", hint: "sk-…", docs: "https://platform.stability.ai/account/keys" },
  { key: "replicate", name: "Replicate", category: "Image", hint: "r8_…", docs: "https://replicate.com/account/api-tokens" },
  { key: "fal", name: "fal.ai", category: "Image", hint: "API key", docs: "https://fal.ai/dashboard/keys" },
  { key: "ideogram", name: "Ideogram", category: "Image", hint: "API key", docs: "https://ideogram.ai/manage-api" },
  { key: "leonardo", name: "Leonardo AI", category: "Image", hint: "API key", docs: "https://app.leonardo.ai/api-access" },
  // Video
  { key: "runway", name: "Runway", category: "Video", hint: "key_…", docs: "https://dev.runwayml.com" },
  { key: "luma", name: "Luma Dream Machine", category: "Video", hint: "luma-…", docs: "https://lumalabs.ai/dream-machine/api/keys" },
  { key: "pika", name: "Pika", category: "Video", hint: "API key", docs: "https://pika.art" },
  { key: "kling", name: "Kling AI", category: "Video", hint: "Access key", docs: "https://klingai.com/global/dev" },
  { key: "heygen", name: "HeyGen", category: "Video", hint: "API key", docs: "https://app.heygen.com/settings" },
  // Voice
  { key: "elevenlabs", name: "ElevenLabs", category: "Voice & Audio", hint: "sk_…", docs: "https://elevenlabs.io/app/settings/api-keys" },
  { key: "deepgram", name: "Deepgram", category: "Voice & Audio", hint: "API key", docs: "https://console.deepgram.com" },
  { key: "assemblyai", name: "AssemblyAI", category: "Voice & Audio", hint: "API key", docs: "https://www.assemblyai.com/app/account" },
  { key: "suno", name: "Suno (music)", category: "Voice & Audio", hint: "API key", docs: "https://suno.com" },
  // Search & tools
  { key: "firecrawl", name: "Firecrawl", category: "Search & Tools", hint: "fc-…", docs: "https://www.firecrawl.dev/app/api-keys" },
  { key: "perplexity", name: "Perplexity", category: "Search & Tools", hint: "pplx-…", docs: "https://www.perplexity.ai/settings/api" },
];

export const SLOT_CATEGORIES: SlotCategory[] = ["Chat", "Image", "Video", "Voice & Audio", "Search & Tools"];

export function maskKey(k: string): string {
  if (k.length <= 8) return "••••";
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}
