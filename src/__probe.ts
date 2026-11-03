import { streamMessage, streamChatCompletion } from "@lovable.dev/ai-gateway";
type C = "anthropic/claude-sonnet-5" | "anthropic/claude-haiku-4-5" | "anthropic/claude-opus-5-5";
export async function a(model: C, signal: AbortSignal) {
  const s = await streamMessage({ model, max_tokens: 8000, system: "x", messages: [{ role: "user", content: "hi" }], tools: [{ name: "t", description: "d", input_schema: { type: "object", properties: {} } }], stream: true }, { signal });
  for await (const e of s) { const x: number = e; }
}
type O = "openai/gpt-5.4-mini" | "google/gemini-3-flash-preview";
export async function b(model: O) {
  const s = await streamChatCompletion({ model, messages: [{ role: "user", content: "hi" }], stream: true });
  for await (const e of s) { const x: number = e; }
}
