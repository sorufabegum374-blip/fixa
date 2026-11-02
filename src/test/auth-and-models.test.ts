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
