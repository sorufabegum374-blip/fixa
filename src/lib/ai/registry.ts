// Central AI model registry. Shared by browser (selector) and server (routing).
// Holds no secrets: each provider names the server-side secret it needs.

export type ProviderId = "gemini" | "groq" | "cerebras" | "openrouter" | "lovable" | "openai" | "anthropic" | "mistral" | "deepseek" | "xai" | "together";

/** Model maker, used to group built-in models in the selector. */
export type ModelFamily = "google" | "openai" | "anthropic";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /** Server-side secret name; never sent to the browser. */
  secret: string;
  baseURL: string;
  /** True when the provider's tier needs no payment method. */
  free: boolean;
  limits: string;
  signupUrl: string;
}

export interface ModelInfo {
  id: string; // registry id, unique across providers
  provider: ProviderId;
  model: string; // provider model id
  label: string;
  strengths: ("chat" | "coding" | "reasoning" | "vision" | "fast")[];
  vision: boolean;
  tools: boolean;
  /** Maker of a built-in model, for grouping in the selector. */
  family?: ModelFamily;
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini (free tier)",
    secret: "GEMINI_API_KEY",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    free: true,
    limits: "Free tier: per-model requests-per-minute and requests-per-day caps set by Google (see AI Studio → Rate limits). Free-tier prompts may be used by Google to improve its products.",
    signupUrl: "https://aistudio.google.com/apikey",
  },
  groq: {
    id: "groq",
    label: "Groq (free plan)",
    secret: "GROQ_API_KEY",
    baseURL: "https://api.groq.com/openai/v1",
    free: true,
    limits: "Free plan: about 30 requests/minute and 1,000 requests/day per model, plus token-per-minute and token-per-day caps.",
    signupUrl: "https://console.groq.com/keys",
  },
  cerebras: {
    id: "cerebras",
    label: "Cerebras (free trial)",
    secret: "CEREBRAS_API_KEY",
    baseURL: "https://api.cerebras.ai/v1",
    free: true,
    limits: "Free trial tier: per-model request and token caps per minute/hour/day, 64k context on free. No payment method needed for the free trial (adding one is only for an optional promo credit).",
    signupUrl: "https://cloud.cerebras.ai",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter (:free models)",
    secret: "OPENROUTER_API_KEY",
    baseURL: "https://openrouter.ai/api/v1",
    free: true,
    limits: "Free models: 20 requests/minute and 50 requests/day (1,000/day once $10 of credits were ever bought). Free models can be removed by OpenRouter at any time.",
    signupUrl: "https://openrouter.ai/keys",
  },
  lovable: {
    id: "lovable",
    label: "Built-in (Lovable AI)",
    secret: "LOVABLE_API_KEY",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    free: false,
    limits: "Uses the workspace's small monthly AI allowance; after that it needs paid credits. Never used automatically — only when you pick it.",
    signupUrl: "",
  },
  openai: {
    id: "openai",
    label: "OpenAI (your own key)",
    secret: "OPENAI_API_KEY",
    baseURL: "https://api.openai.com/v1",
    free: false,
    limits: "Optional. Billed to your own OpenAI account. Not needed — the built-in OpenAI models work without a key. Never used automatically.",
    signupUrl: "https://platform.openai.com/api-keys",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic Claude (your own key)",
    secret: "ANTHROPIC_API_KEY",
    baseURL: "https://api.anthropic.com/v1",
    free: false,
    limits: "Optional. Billed to your own Anthropic account. Not needed — the built-in Claude models work without a key. Never used automatically.",
    signupUrl: "https://console.anthropic.com/settings/keys",
  },
  mistral: { id: "mistral", label: "Mistral (your own key)", secret: "MISTRAL_API_KEY", baseURL: "https://api.mistral.ai/v1", free: false, limits: "Optional. Billed to your own Mistral account. Never used automatically.", signupUrl: "https://console.mistral.ai/api-keys" },
  deepseek: { id: "deepseek", label: "DeepSeek (your own key)", secret: "DEEPSEEK_API_KEY", baseURL: "https://api.deepseek.com/v1", free: false, limits: "Optional. Billed to your own DeepSeek account. Never used automatically.", signupUrl: "https://platform.deepseek.com/api_keys" },
  xai: { id: "xai", label: "xAI Grok (your own key)", secret: "XAI_API_KEY", baseURL: "https://api.x.ai/v1", free: false, limits: "Optional. Billed to your own xAI account. Never used automatically.", signupUrl: "https://console.x.ai" },
  together: { id: "together", label: "Together AI (your own key)", secret: "TOGETHER_API_KEY", baseURL: "https://api.together.xyz/v1", free: false, limits: "Optional. Billed to your own Together account. Never used automatically.", signupUrl: "https://api.together.ai/settings/api-keys" },
};

export const MODELS: ModelInfo[] = [
  { id: "gemini:flash", provider: "gemini", model: "gemini-3.8-flash", label: "Gemini 3.8 Flash", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true },
  { id: "gemini:flash-lite", provider: "gemini", model: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", strengths: ["chat", "fast", "vision"], vision: true, tools: true },
  { id: "groq:gpt-oss-120b", provider: "groq", model: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Groq)", strengths: ["reasoning", "coding"], vision: false, tools: true },
  { id: "groq:qwen", provider: "groq", model: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B (Groq)", strengths: ["coding", "fast"], vision: false, tools: true },
  { id: "groq:llama-70b", provider: "groq", model: "openai/gpt-oss-20b", label: "GPT-OSS 20B (Groq)", strengths: ["chat", "reasoning", "fast"], vision: false, tools: true },
  { id: "cerebras:gpt-oss-120b", provider: "cerebras", model: "gpt-oss-120b", label: "GPT-OSS 120B (Cerebras)", strengths: ["reasoning", "coding", "fast"], vision: false, tools: true },
  { id: "cerebras:qwen", provider: "cerebras", model: "qwen-3.8-27b", label: "Qwen 3.8 27B (Cerebras)", strengths: ["coding", "fast"], vision: false, tools: true },
  { id: "openrouter:gemma", provider: "openrouter", model: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (OpenRouter free)", strengths: ["chat", "vision"], vision: true, tools: true },
  { id: "openrouter:nemotron", provider: "openrouter", model: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "Nemotron 3 Ultra (OpenRouter free)", strengths: ["reasoning"], vision: false, tools: true },
  { id: "openrouter:north-code", provider: "openrouter", model: "cohere/north-mini-code:free", label: "North Mini Code (OpenRouter free)", strengths: ["coding"], vision: false, tools: true },
  { id: "lovable:gemini-flash", provider: "lovable", model: "google/gemini-3-flash-preview", label: "Built-in Gemini Flash (uses allowance)", strengths: ["chat", "coding", "vision"], vision: true, tools: true, family: "google" },
  { id: "lovable:gpt-6-astra", provider: "lovable", model: "openai/gpt-6-astra", label: "OpenAI GPT-6 Astra", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.5", provider: "lovable", model: "openai/gpt-5.5", label: "OpenAI GPT-5.5", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.4-mini", provider: "lovable", model: "openai/gpt-5.4-mini", label: "OpenAI GPT-5.4 Mini", strengths: ["chat", "coding", "fast", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.6-sol", provider: "lovable", model: "openai/gpt-5.6-sol", label: "OpenAI GPT-5.6 Sol", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.6-terra", provider: "lovable", model: "openai/gpt-5.6-terra", label: "OpenAI GPT-5.6 Terra", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.6-luna", provider: "lovable", model: "openai/gpt-5.6-luna", label: "OpenAI GPT-5.6 Luna", strengths: ["chat", "fast", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.5-pro", provider: "lovable", model: "openai/gpt-5.5-pro", label: "OpenAI GPT-5.5 Pro", strengths: ["coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.4-pro", provider: "lovable", model: "openai/gpt-5.4-pro", label: "OpenAI GPT-5.4 Pro", strengths: ["coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.4", provider: "lovable", model: "openai/gpt-5.4", label: "OpenAI GPT-5.4", strengths: ["chat", "coding", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.4-nano", provider: "lovable", model: "openai/gpt-5.4-nano", label: "OpenAI GPT-5.4 Nano", strengths: ["chat", "fast", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:gpt-5.2", provider: "lovable", model: "openai/gpt-5.2", label: "OpenAI GPT-5.2", strengths: ["chat", "coding", "vision"], vision: true, tools: true, family: "openai" },
  { id: "lovable:claude-sonnet-5", provider: "lovable", model: "anthropic/claude-sonnet-5", label: "Claude Sonnet 5", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "anthropic" },
  { id: "lovable:claude-haiku-4-5", provider: "lovable", model: "anthropic/claude-haiku-4-5", label: "Claude Haiku 4.5", strengths: ["chat", "fast", "vision"], vision: true, tools: true, family: "anthropic" },
  { id: "lovable:claude-opus-5-5", provider: "lovable", model: "anthropic/claude-opus-5-5", label: "Claude Opus 5.5", strengths: ["coding", "reasoning", "vision"], vision: true, tools: true, family: "anthropic" },
  { id: "openai:gpt-5.6-sol", provider: "openai", model: "gpt-5.6-sol", label: "GPT-5.6 Sol (your key)", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.6-terra", provider: "openai", model: "gpt-5.6-terra", label: "GPT-5.6 Terra (your key)", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.6-luna", provider: "openai", model: "gpt-5.6-luna", label: "GPT-5.6 Luna (your key)", strengths: ["chat", "fast", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.5-pro", provider: "openai", model: "gpt-5.5-pro", label: "GPT-5.5 Pro (your key)", strengths: ["coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.4-pro", provider: "openai", model: "gpt-5.4-pro", label: "GPT-5.4 Pro (your key)", strengths: ["coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.4", provider: "openai", model: "gpt-5.4", label: "GPT-5.4 (your key)", strengths: ["chat", "coding", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.4-nano", provider: "openai", model: "gpt-5.4-nano", label: "GPT-5.4 Nano (your key)", strengths: ["chat", "fast", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.2", provider: "openai", model: "gpt-5.2", label: "GPT-5.2 (your key)", strengths: ["chat", "coding", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-6-astra", provider: "openai", model: "gpt-6-astra", label: "GPT-6 Astra (your key)", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "openai:gpt-5.5", provider: "openai", model: "gpt-5.5", label: "GPT-5.5 (your key)", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "openai" },
  { id: "anthropic:claude-opus-5-5", provider: "anthropic", model: "claude-opus-5-5", label: "Claude Opus 5.5 (your key)", strengths: ["coding", "reasoning", "vision"], vision: true, tools: true, family: "anthropic" },
  { id: "openai:gpt-5.4-mini", provider: "openai", model: "gpt-5.4-mini", label: "GPT-5.4 Mini (your key)", strengths: ["chat", "coding", "fast", "vision"], vision: true, tools: true, family: "openai" },
  { id: "anthropic:claude-sonnet-5", provider: "anthropic", model: "claude-sonnet-5", label: "Claude Sonnet 5 (your key)", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true, family: "anthropic" },
  { id: "anthropic:claude-haiku-4-5", provider: "anthropic", model: "claude-haiku-4-5", label: "Claude Haiku 4.5 (your key)", strengths: ["chat", "fast", "vision"], vision: true, tools: true, family: "anthropic" },
  { id: "mistral:large", provider: "mistral", model: "mistral-large-latest", label: "Mistral Large (your key)", strengths: ["chat", "coding", "reasoning"], vision: false, tools: true },
  { id: "mistral:small", provider: "mistral", model: "mistral-small-latest", label: "Mistral Small (your key)", strengths: ["chat", "fast"], vision: false, tools: true },
  { id: "deepseek:chat", provider: "deepseek", model: "deepseek-chat", label: "DeepSeek Chat (your key)", strengths: ["chat", "coding"], vision: false, tools: true },
  { id: "deepseek:reasoner", provider: "deepseek", model: "deepseek-reasoner", label: "DeepSeek Reasoner (your key)", strengths: ["reasoning"], vision: false, tools: false },
  { id: "xai:grok", provider: "xai", model: "grok-4", label: "Grok 4 (your key)", strengths: ["chat", "coding", "reasoning", "vision"], vision: true, tools: true },
  { id: "together:llama", provider: "together", model: "meta-llama/Llama-3.3-70B-Instruct-Turbo", label: "Llama 3.3 70B (Together, your key)", strengths: ["chat", "coding"], vision: false, tools: true },
];

export const FAMILY_LABELS: Record<ModelFamily, string> = { google: "Google Gemini", openai: "OpenAI", anthropic: "Anthropic Claude" };

/** Claude models speak the Messages API; everything else uses Chat Completions. */
export function usesMessagesApi(m: Pick<ModelInfo, "provider" | "model">): boolean {
  return m.provider === "anthropic" || m.model.startsWith("anthropic/");
}

/** Models offered in the Pack Creator: Auto plus the built-in models (no personal key needed). */
export const PACK_MODELS = MODELS.filter((m) => m.provider === "lovable");

/** Resolves a Pack Creator choice to a built-in model, or undefined for Auto/unknown. */
export function packModel(id: string | undefined): ModelInfo | undefined {
  return PACK_MODELS.find((m) => m.id === id);
}

export const AUTO_MODEL = "auto";

export function findModel(id: string | undefined): ModelInfo | undefined {
  return MODELS.find((m) => m.id === id);
}

/**
 * Ordered list of models to try. The chosen model goes first; fallback only uses
 * free providers with a configured key, never the paid built-in provider unless
 * the user explicitly picked it. Vision requests only use vision models.
 */
export function fallbackChain(
  selected: string | undefined,
  configured: ReadonlySet<ProviderId>,
  needsVision = false,
  coolingDown: ReadonlySet<string> = new Set(),
): ModelInfo[] {
  const usable = (m: ModelInfo) => configured.has(m.provider) && (!needsVision || m.vision);
  const chosen = findModel(selected);
  const chain: ModelInfo[] = [];
  if (chosen && usable(chosen)) chain.push(chosen);
  for (const m of MODELS) {
    if (m === chosen || !PROVIDERS[m.provider].free || !usable(m) || coolingDown.has(m.id)) continue;
    chain.push(m);
  }
  return chain;
}
