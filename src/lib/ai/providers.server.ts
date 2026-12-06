// Server-only multi-provider chat client with streaming, tool calls and
// automatic fallback. OpenAI-compatible models use /chat/completions; Claude
// models use the Messages API (/messages). Keys come from server secrets.
import { GatewayError, streamMessage } from "@lovable.dev/ai-gateway";
import { PROVIDERS, fallbackChain, usesMessagesApi, type ModelInfo, type ProviderId } from "./registry";
import { applyAnthropicEvent, newStreamState, toAnthropic, toAnthropicTools } from "./anthropic";

/** Output budget for Claude chat replies (the Messages API requires one). */
const CLAUDE_MAX_TOKENS = 32000;
type BuiltInClaude = "anthropic/claude-sonnet-5" | "anthropic/claude-haiku-4-5" | "anthropic/claude-opus-5-5";

export function configuredProviders(): Set<ProviderId> {
  const set = new Set<ProviderId>();
  for (const p of Object.values(PROVIDERS)) if (process.env[p.secret]) set.add(p.id);
  return set;
}

type Msg = Record<string, unknown>;
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

function toolActivity(name: string) {
  switch (name) {
    case "web_search": return "Searching the web";
    case "weather": return "Checking the weather";
    case "minecraft_server": return "Checking Minecraft server status";
    case "wikipedia": return "Looking up reference information";
    default: return "Looking up current information";
  }
}

// Models that just hit a quota/outage are skipped for a while so fallback
// doesn't waste requests re-hitting them (per worker instance).
const cooldownUntil = new Map<string, number>();
const COOLDOWN_MS = 60_000;
export function coolingDown(now = Date.now()): Set<string> {
  const out = new Set<string>();
  for (const [id, t] of cooldownUntil) { if (t > now) out.add(id); else cooldownUntil.delete(id); }
  return out;
}
export function markCooldown(id: string, ms = COOLDOWN_MS) { cooldownUntil.set(id, Date.now() + ms); }

export class ProviderError extends Error {
  constructor(message: string, public status: number, public retryable: boolean) { super(message); }
}

export type UserKeys = Partial<Record<ProviderId, string>>;
const keyFor = (m: ModelInfo, keys?: UserKeys) => keys?.[m.provider] || process.env[PROVIDERS[m.provider].secret] || "";

function headersFor(m: ModelInfo, keys?: UserKeys): Record<string, string> {
  const key = keyFor(m, keys);
  const h: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${key}` };
  if (m.provider === "openrouter") { h["HTTP-Referer"] = "https://nova-ai.app"; h["X-Title"] = "Fixa"; }
  return h;
}

function gatewayFailure(e: unknown): ProviderError {
  if (e instanceof GatewayError) {
    const status = e.httpStatus ?? 502;
    const msg = status === 429 ? "Built-in AI is busy right now. Try again shortly."
      : status === 402 ? "Built-in AI credits are used up. Add credits in workspace settings."
      : `Built-in AI: ${String(e.message).slice(0, 200)}`;
    return new ProviderError(msg, status, false);
  }
  return e instanceof ProviderError ? e : new ProviderError(e instanceof Error ? e.message : "Claude failed", 502, true);
}

/** One streamed Claude reply via the Messages API (built-in gateway or your own Anthropic key). */
async function streamClaude(m: ModelInfo, messages: Msg[], tools: unknown[] | undefined, onText: (t: string) => void, signal?: AbortSignal, keys?: UserKeys) {
  const { system, messages: msgs } = toAnthropic(messages);
  const claudeTools = tools && m.tools ? toAnthropicTools(tools) : [];
  const state = newStreamState();
  if (m.provider === "lovable") {
    try {
      const stream = await streamMessage({
        model: m.model as BuiltInClaude,
        max_tokens: CLAUDE_MAX_TOKENS,
        ...(system ? { system } : {}),
        messages: msgs as never,
        ...(claudeTools.length ? { tools: claudeTools } : {}),
      }, signal ? { signal } : {});
      for await (const ev of stream) { applyAnthropicEvent(state, ev, onText); if (state.done) break; }
    } catch (e) { if (signal?.aborted) throw e; throw gatewayFailure(e); }
    return { text: state.text, calls: state.calls };
  }
  const res = await fetch(`${PROVIDERS[m.provider].baseURL}/messages`, {
    method: "POST",
    signal: signal ?? null,
    headers: { "Content-Type": "application/json", "x-api-key": keyFor(m, keys), "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: m.model, max_tokens: CLAUDE_MAX_TOKENS, stream: true, ...(system ? { system } : {}), messages: msgs, ...(claudeTools.length ? { tools: claudeTools } : {}) }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    let msg = `${PROVIDERS[m.provider].label} returned status ${res.status}.`;
    try { const j = JSON.parse(detail); if (j.error?.message) msg = `${PROVIDERS[m.provider].label}: ${String(j.error.message).slice(0, 200)}`; } catch { /* keep */ }
    if (res.status === 429 || res.status === 529) msg = `${PROVIDERS[m.provider].label} is rate limited or overloaded.`;
    throw new ProviderError(msg, res.status, res.status === 429 || res.status >= 500);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    while (!state.done) {
      const { value, done } = await reader.read();
      buf += done ? dec.decode() : dec.decode(value, { stream: true });
      if (done && buf.trim()) buf += "\n";
      let i;
      while ((i = buf.indexOf("\n")) >= 0 && !state.done) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        let ev: unknown;
        try { ev = JSON.parse(line.slice(5).trim()); } catch { continue; }
        try { applyAnthropicEvent(state, ev, onText); } catch (e) { throw new ProviderError(e instanceof Error ? e.message : "Claude error", 502, true); }
      }
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return { text: state.text, calls: state.calls };
}

/** One streamed completion. Emits text deltas; returns final text + tool calls. */
async function streamOnce(m: ModelInfo, messages: Msg[], tools: unknown[] | undefined, onText: (t: string) => void, signal?: AbortSignal, keys?: UserKeys) {
  if (usesMessagesApi(m)) return streamClaude(m, messages, tools, onText, signal, keys);
  const res = await fetch(`${PROVIDERS[m.provider].baseURL}/chat/completions`, {
    method: "POST",
    headers: headersFor(m, keys),
    signal: signal ?? null,
    body: JSON.stringify({ model: m.model, messages, stream: true, ...(tools && m.tools ? { tools } : {}) }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    let msg = `${PROVIDERS[m.provider].label} returned status ${res.status}.`;
    try { const j = JSON.parse(detail); const e = Array.isArray(j) ? j[0]?.error : j.error; if (e?.message) msg = `${PROVIDERS[m.provider].label}: ${String(e.message).slice(0, 200)}`; } catch { /* keep */ }
    if (res.status === 429) msg = `${PROVIDERS[m.provider].label} quota or rate limit reached.`;
    throw new ProviderError(msg, res.status, res.status === 429 || res.status >= 500 || (m.provider !== "lovable" && (res.status === 404 || res.status === 400)));
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "";
  const calls: ToolCall[] = [];
  let completed = false;
  try {
  while (!completed) {
    const { value, done } = await reader.read();
    buf += done ? dec.decode() : dec.decode(value, { stream: true });
    if (done && buf.trim()) buf += "\n";
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") { completed = true; break; }
      let j: { choices?: { delta?: { content?: string; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[]; error?: { message?: string } };
      try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw new ProviderError(j.error.message ?? "Provider error", 502, true);
      const d = j.choices?.[0]?.delta;
      if (d?.content) { text += d.content; onText(d.content); }
      for (const tc of d?.tool_calls ?? []) {
        const idx = tc.index ?? 0;
        calls[idx] ??= { id: tc.id ?? `call_${idx}`, type: "function", function: { name: "", arguments: "" } };
        if (tc.id) calls[idx].id = tc.id;
        if (tc.function?.name) calls[idx].function.name += tc.function.name;
        if (tc.function?.arguments) calls[idx].function.arguments += tc.function.arguments;
      }
    }
    if (done) break;
  }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return { text, calls: calls.filter(Boolean) };
}

export interface RunOptions {
  selected?: string | undefined;
  messages: Msg[];
  needsVision?: boolean;
  tools?: unknown[];
  runTool?: (name: string, args: string) => Promise<unknown>;
  onText: (t: string) => void;
  onModel: (m: ModelInfo, note?: string) => void;
  onActivity?: ((label: string) => void) | undefined;
  signal?: AbortSignal;
  /** The user's own keys from API Slots; override server secrets for that provider. */
  userKeys?: UserKeys;
}

/** Runs the tool loop on the first working model, falling back on quota/provider failure. */
export async function runChat(o: RunOptions): Promise<{ text: string; model: ModelInfo }> {
  const chain = fallbackChain(o.selected, new Set([...configuredProviders(), ...(Object.keys(o.userKeys ?? {}) as ProviderId[])]), o.needsVision, coolingDown());
  if (!chain.length) {
    throw new ProviderError(
      o.needsVision
        ? "No image-capable free model is configured. Add a Gemini or OpenRouter key, or pick a vision model."
        : "No free AI provider key is configured yet. Add GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY, or pick a built-in OpenAI, Claude or Gemini model.",
      503, false);
  }
  const errors: string[] = [];
  for (const m of chain) {
    let produced = false;
    o.onModel(m, errors.length ? `Switched to ${m.label} after: ${errors[errors.length - 1]}` : undefined);
    try {
      const convo = [...o.messages];
      for (let round = 0; round < 4; round++) {
        const { text, calls } = await streamOnce(m, convo, round < 3 ? o.tools : undefined, (t) => { produced = true; o.onText(t); }, o.signal, o.userKeys);
        if (!calls.length || !o.runTool) return { text, model: m };
        convo.push({ role: "assistant", content: text || null, tool_calls: calls });
        for (const c of calls) {
          o.onActivity?.(toolActivity(c.function.name));
          const out = await o.runTool(c.function.name, c.function.arguments).catch((e) => ({ error: e instanceof Error ? e.message : "Lookup failed" }));
          o.onActivity?.("Thinking");
          convo.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out).slice(0, 6000) });
        }
      }
      return { text: "", model: m };
    } catch (e) {
      if (o.signal?.aborted) throw e;
      const err = e instanceof ProviderError ? e : new ProviderError(e instanceof Error ? e.message : "Provider failed", 502, true);
      // Once text has streamed to the user we cannot cleanly switch models.
       if (produced || !err.retryable || m.provider === "lovable") throw err;
      if (err.status === 429 || err.status >= 500) markCooldown(m.id);
      errors.push(err.message);
    }
  }
  throw new ProviderError(`All configured models failed. ${errors.join(" | ")}`, 502, false);
}
