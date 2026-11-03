import { describe, expect, it } from "vitest";
import { fallbackChain, MODELS, PROVIDERS } from "@/lib/ai/registry";
import { safeRedirect } from "@/lib/auth-client";

describe("post-login redirect", () => {
  it("returns users to the page they came from", () => {
    expect(safeRedirect("/pack-creator?x=1")).toBe("/pack-creator?x=1");
  });
  it("rejects other sites and auth pages", () => {
    expect(safeRedirect("https://evil.com")).toBe("/chat");
    expect(safeRedirect("//evil.com")).toBe("/chat");
    expect(safeRedirect("/login")).toBe("/chat");
    expect(safeRedirect(undefined)).toBe("/chat");
  });
});

describe("model fallback", () => {
  const all = new Set(["gemini", "groq", "openrouter", "lovable"] as const);
  it("tries the chosen model first", () => {
    expect(fallbackChain("groq:qwen", all)[0]!.id).toBe("groq:qwen");
  });
  it("never falls back to the paid built-in model", () => {
    expect(fallbackChain("groq:qwen", all).some((m) => m.provider === "lovable")).toBe(false);
    expect(fallbackChain("auto", all).some((m) => m.provider === "lovable")).toBe(false);
  });
  it("uses the built-in model only when explicitly picked", () => {
    expect(fallbackChain("lovable:gemini-flash", all)[0]!.provider).toBe("lovable");
  });
  it("skips providers without a key", () => {
    expect(fallbackChain("gemini:flash", new Set(["groq"] as const)).every((m) => m.provider === "groq")).toBe(true);
  });
  it("only uses image-capable models for images", () => {
    expect(fallbackChain("auto", all, true).every((m) => m.vision)).toBe(true);
  });
  it("lists only no-payment providers as free", () => {
    expect(PROVIDERS.lovable.free).toBe(false);
    expect(MODELS.filter((m) => PROVIDERS[m.provider].free).length).toBeGreaterThan(0);
  });
});

import { fallbackChain as fc2 } from "@/lib/ai/registry";
import { describe as d2, it as i2, expect as e2 } from "vitest";
d2("cooldown and cerebras", () => {
  i2("skips rate-limited models during fallback", () => {
    const chain = fc2("auto", new Set(["cerebras", "groq"] as const), false, new Set(["cerebras:gpt-oss-120b"]));
    e2(chain.some((m) => m.id === "cerebras:gpt-oss-120b")).toBe(false);
    e2(chain.some((m) => m.id === "cerebras:qwen")).toBe(true);
  });
  i2("never falls back to the paid built-in model", () => {
    const chain = fc2("cerebras:qwen", new Set(["cerebras", "lovable"] as const));
    e2(chain.every((m) => m.provider !== "lovable")).toBe(true);
  });
});

import { findModel as fm3, packModel, usesMessagesApi } from "@/lib/ai/registry";
import { applyAnthropicEvent, newStreamState, toAnthropic, toAnthropicTools } from "@/lib/ai/anthropic";
import { describe as d3, it as i3, expect as e3 } from "vitest";

d3("built-in OpenAI and Claude models", () => {
  const builtIn = new Set(["lovable"] as const);
  i3("offers the requested OpenAI and Claude models through the built-in service (no personal key)", () => {
    for (const [id, model, label] of [
      ["lovable:gpt-6-astra", "openai/gpt-6-astra", "OpenAI GPT-6 Astra"],
      ["lovable:gpt-5.5", "openai/gpt-5.5", "OpenAI GPT-5.5"],
      ["lovable:gpt-5.4-mini", "openai/gpt-5.4-mini", "OpenAI GPT-5.4 Mini"],
      ["lovable:claude-sonnet-5", "anthropic/claude-sonnet-5", "Claude Sonnet 5"],
      ["lovable:claude-haiku-4-5", "anthropic/claude-haiku-4-5", "Claude Haiku 4.5"],
      ["lovable:claude-opus-5-5", "anthropic/claude-opus-5-5", "Claude Opus 5.5"],
    ] as const) {
      const m = fm3(id)!;
      e3(m.provider).toBe("lovable");
      e3(m.model).toBe(model);
      e3(m.label).toBe(label);
      e3(PROVIDERS[m.provider].secret).toBe("LOVABLE_API_KEY");
    }
  });
  i3("built-in Claude works with only the built-in key configured", () => {
    e3(fallbackChain("lovable:claude-sonnet-5", builtIn)[0]!.id).toBe("lovable:claude-sonnet-5");
  });
  i3("personal OpenAI / Anthropic keys are optional and never used automatically", () => {
    e3(PROVIDERS.openai.secret).toBe("OPENAI_API_KEY");
    e3(PROVIDERS.anthropic.secret).toBe("ANTHROPIC_API_KEY");
    const chain = fallbackChain("auto", new Set(["openai", "anthropic", "groq"] as const));
    e3(chain.every((m) => m.provider === "groq")).toBe(true);
  });
  i3("routes Claude to the Messages API and others to Chat Completions", () => {
    e3(usesMessagesApi(fm3("lovable:claude-haiku-4-5")!)).toBe(true);
    e3(usesMessagesApi(fm3("anthropic:claude-sonnet-5")!)).toBe(true);
    e3(usesMessagesApi(fm3("lovable:gpt-5.4-mini")!)).toBe(false);
    e3(usesMessagesApi(fm3("gemini:flash")!)).toBe(false);
  });
  i3("Pack Creator only accepts built-in models", () => {
    e3(packModel("lovable:claude-sonnet-5")?.model).toBe("anthropic/claude-sonnet-5");
    e3(packModel("lovable:gpt-5.4-mini")?.model).toBe("openai/gpt-5.4-mini");
    e3(packModel("groq:qwen")).toBeUndefined();
    e3(packModel("auto")).toBeUndefined();
  });
});

d3("Claude message conversion", () => {
  i3("moves system prompts out and keeps user/assistant turns alternating", () => {
    const r = toAnthropic([{ role: "system", content: "Be Nova." }, { role: "user", content: "hi" }, { role: "assistant", content: "hello" }, { role: "user", content: "again" }]);
    e3(r.system).toBe("Be Nova.");
    e3(r.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  });
  i3("converts images and tool calls", () => {
    const r = toAnthropic([
      { role: "user", content: [{ type: "text", text: "what is this" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] },
      { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "lookup", arguments: '{"q":"x"}' } }] },
      { role: "tool", tool_call_id: "c1", content: '{"ok":true}' },
    ]);
    e3(r.messages[0]!.content[1]).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } });
    e3(r.messages[1]!.content[0]).toEqual({ type: "tool_use", id: "c1", name: "lookup", input: { q: "x" } });
    e3(r.messages[2]!.content[0]).toEqual({ type: "tool_result", tool_use_id: "c1", content: '{"ok":true}' });
    e3(toAnthropicTools([{ type: "function", function: { name: "lookup", description: "d", parameters: { type: "object", properties: {} } } }])[0]!.name).toBe("lookup");
  });
  i3("folds streamed events into text and tool calls and stops on message_stop", () => {
    const s = newStreamState(); let seen = "";
    for (const ev of [
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hi " } },
      { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "t1", name: "lookup" } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"q":' } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '"x"}' } },
      { type: "message_stop" },
    ]) applyAnthropicEvent(s, ev, (t) => { seen += t; });
    e3(seen).toBe("Hi ");
    e3(s.calls[0]!.function).toEqual({ name: "lookup", arguments: '{"q":"x"}' });
    e3(s.done).toBe(true);
  });
});
