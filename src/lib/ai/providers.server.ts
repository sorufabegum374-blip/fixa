// Server-only multi-provider chat client (OpenAI-compatible endpoints) with
// streaming, tool calls and automatic fallback. Keys come from server secrets.
import { PROVIDERS, fallbackChain, type ModelInfo, type ProviderId } from "./registry";

export function configuredProviders(): Set<ProviderId> {
  const set = new Set<ProviderId>();
  for (const p of Object.values(PROVIDERS)) if (process.env[p.secret]) set.add(p.id);
  return set;
}

type Msg = Record<string, unknown>;
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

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

function headersFor(m: ModelInfo): Record<string, string> {
  const p = PROVIDERS[m.provider];
  const key = process.env[p.secret] ?? "";
  const h: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${key}` };
  if (m.provider === "openrouter") { h["HTTP-Referer"] = "https://nova-ai.app"; h["X-Title"] = "Nova AI"; }
  return h;
}

/** One streamed completion. Emits text deltas; returns final text + tool calls. */
async function streamOnce(m: ModelInfo, messages: Msg[], tools: unknown[] | undefined, onText: (t: string) => void, signal?: AbortSignal) {
  const res = await fetch(`${PROVIDERS[m.provider].baseURL}/chat/completions`, {
    method: "POST",
    headers: headersFor(m),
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
  signal?: AbortSignal;
}

/** Runs the tool loop on the first working model, falling back on quota/provider failure. */
export async function runChat(o: RunOptions): Promise<{ text: string; model: ModelInfo }> {
  const chain = fallbackChain(o.selected, configuredProviders(), o.needsVision, coolingDown());
  if (!chain.length) {
    throw new ProviderError(
      o.needsVision
        ? "No image-capable free model is configured. Add a Gemini or OpenRouter key, or pick a vision model."
        : "No free AI provider key is configured yet. Add GEMINI_API_KEY, GROQ_API_KEY or OPENROUTER_API_KEY, or choose the Built-in model.",
      503, false);
  }
  const errors: string[] = [];
  for (const m of chain) {
    let produced = false;
    o.onModel(m, errors.length ? `Switched to ${m.label} after: ${errors[errors.length - 1]}` : undefined);
    try {
      const convo = [...o.messages];
      for (let round = 0; round < 4; round++) {
        const { text, calls } = await streamOnce(m, convo, round < 3 ? o.tools : undefined, (t) => { produced = true; o.onText(t); }, o.signal);
        if (!calls.length || !o.runTool) return { text, model: m };
        convo.push({ role: "assistant", content: text || null, tool_calls: calls });
        for (const c of calls) {
          const out = await o.runTool(c.function.name, c.function.arguments).catch((e) => ({ error: e instanceof Error ? e.message : "Lookup failed" }));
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
