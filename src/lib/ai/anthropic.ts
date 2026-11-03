// Pure helpers for the Anthropic Messages API: converts the app's
// OpenAI-style conversation into Messages format and folds streamed events
// back into text + tool calls. Browser-safe and unit-tested.

type Msg = Record<string, unknown>;
export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type Block = Record<string, unknown>;
export interface AnthropicMessage { role: "user" | "assistant"; content: Block[] }

function imageBlock(url: string): Block {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (m) return { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } };
  return { type: "image", source: { type: "url", url } };
}

function contentBlocks(content: unknown): Block[] {
  if (typeof content === "string") return content ? [{ type: "text", text: content }] : [];
  if (!Array.isArray(content)) return [];
  const out: Block[] = [];
  for (const part of content as Block[]) {
    if (part["type"] === "text" && typeof part["text"] === "string" && part["text"]) out.push({ type: "text", text: part["text"] });
    else if (part["type"] === "image_url") {
      const iu = part["image_url"] as { url?: string } | string | undefined;
      const url = typeof iu === "string" ? iu : iu?.url;
      if (url) out.push(imageBlock(url));
    }
  }
  return out;
}

function parseArgs(raw: string): unknown {
  try { const v = JSON.parse(raw || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}

/** OpenAI-style messages -> Anthropic `system` + alternating user/assistant messages. */
export function toAnthropic(messages: Msg[]): { system: string; messages: AnthropicMessage[] } {
  const system: string[] = [];
  const out: AnthropicMessage[] = [];
  const push = (role: "user" | "assistant", blocks: Block[]) => {
    if (!blocks.length) return;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  };
  for (const m of messages) {
    const role = m["role"];
    if (role === "system") {
      const t = contentBlocks(m["content"]).map((b) => b["text"]).filter(Boolean).join("\n");
      if (t) system.push(t);
    } else if (role === "assistant") {
      const blocks = contentBlocks(m["content"]);
      for (const c of (m["tool_calls"] as ToolCall[] | undefined) ?? []) {
        blocks.push({ type: "tool_use", id: c.id, name: c.function.name, input: parseArgs(c.function.arguments) });
      }
      push("assistant", blocks);
    } else if (role === "tool") {
      const c = m["content"];
      push("user", [{ type: "tool_result", tool_use_id: String(m["tool_call_id"] ?? ""), content: typeof c === "string" ? c : JSON.stringify(c) }]);
    } else {
      push("user", contentBlocks(m["content"]));
    }
  }
  // Messages API requires the conversation to start with a user turn.
  if (out[0]?.role !== "user") out.unshift({ role: "user", content: [{ type: "text", text: "Hello." }] });
  return { system: system.join("\n\n"), messages: out };
}

/** OpenAI function tools -> Anthropic tools. */
export function toAnthropicTools(tools: unknown[] | undefined) {
  return (tools ?? []).flatMap((t) => {
    const f = (t as { function?: { name?: string; description?: string; parameters?: Record<string, unknown> } }).function;
    if (!f?.name) return [];
    return [{ name: f.name, description: f.description ?? "", input_schema: { type: "object" as const, ...(f.parameters ?? {}) } }];
  });
}

export interface StreamState { text: string; calls: ToolCall[]; blocks: Map<number, number>; done: boolean }
export const newStreamState = (): StreamState => ({ text: "", calls: [], blocks: new Map(), done: false });

/** Applies one Messages SSE event. Throws on an `error` event. */
export function applyAnthropicEvent(state: StreamState, ev: unknown, onText: (t: string) => void) {
  const e = ev as { type?: string; index?: number; content_block?: { type?: string; id?: string; name?: string }; delta?: { type?: string; text?: string; partial_json?: string }; error?: { message?: string } };
  switch (e.type) {
    case "content_block_start":
      if (e.content_block?.type === "tool_use") {
        state.blocks.set(e.index ?? 0, state.calls.length);
        state.calls.push({ id: e.content_block.id ?? `call_${state.calls.length}`, type: "function", function: { name: e.content_block.name ?? "", arguments: "" } });
      }
      break;
    case "content_block_delta":
      if (e.delta?.type === "text_delta" && e.delta.text) { state.text += e.delta.text; onText(e.delta.text); }
      else if (e.delta?.type === "input_json_delta") {
        const call = state.calls[state.blocks.get(e.index ?? 0) ?? -1];
        if (call) call.function.arguments += e.delta.partial_json ?? "";
      }
      break;
    case "message_stop":
      state.done = true;
      break;
    case "error":
      throw Object.assign(new Error(e.error?.message ?? "Claude returned an error."), { status: 502 });
  }
}
