import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runChat } from "@/lib/ai/providers.server";

const completion = () => new Response('data: {"choices":[{"delta":{"content":"51"}}]}\n\ndata: [DONE]\n\n');
const options = () => ({ selected: "auto", messages: [{ role: "user", content: "17 * 3" }], onText: vi.fn(), onModel: vi.fn(), onActivity: vi.fn() });

const webSearchCall = () => new Response([
  `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "search-1", function: { name: "web_search", arguments: '{"query":"Minecraft update"}' } }] } }] })}`,
  "data: [DONE]",
  "",
].join("\n"));

beforeEach(() => {
  for (const key of ["GEMINI_API_KEY", "GROQ_API_KEY", "CEREBRAS_API_KEY", "OPENROUTER_API_KEY", "LOVABLE_API_KEY"]) vi.stubEnv(key, "");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("provider streams", () => {
  it("finishes on DONE even when the connection stays open", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const cancel = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"51"}}]}\n\ndata: [DONE]\n\n')); },
      cancel,
    }))));
    expect((await runChat({ ...options(), selected: "groq:gpt-oss-120b" })).text).toBe("51");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("switches to another free model after quota exhaustion", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubEnv("LOVABLE_API_KEY", "test-paid-key");
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })).mockImplementation(() => Promise.resolve(completion()));
    vi.stubGlobal("fetch", fetcher);
    const result = await runChat({ ...options(), selected: "groq:qwen" });
    expect(result.text).toBe("51");
    expect(result.model.provider).toBe("groq");
    expect(fetcher.mock.calls.every(([url]) => !String(url).includes("ai.gateway.lovable.dev"))).toBe(true);
  });

  it("switches on a provider outage before any text is emitted", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockImplementation(() => Promise.resolve(completion()));
    vi.stubGlobal("fetch", fetcher);
    const result = await runChat({ ...options(), selected: "groq:llama-70b" });
    expect(result.text).toBe("51");
    expect(result.model.id).not.toBe("groq:llama-70b");
  });

  it("does not retry an invalid credential", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const fetcher = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(runChat({ ...options(), selected: "groq:gpt-oss-120b" })).rejects.toThrow("401");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("propagates explicit cancellation without fallback", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn().mockRejectedValue(new DOMException("Cancelled", "AbortError"));
    vi.stubGlobal("fetch", fetcher);
    await expect(runChat({ ...options(), signal: controller.signal, selected: "groq:gpt-oss-120b" })).rejects.toThrow("Cancelled");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[1].signal).toBe(controller.signal);
  });

  it("reports live web-search and thinking activity around a tool call", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(webSearchCall()).mockResolvedValueOnce(completion()));
    const onActivity = vi.fn();
    const runTool = vi.fn(async () => ({ results: ["Minecraft update"] }));
    const result = await runChat({
      ...options(),
      selected: "groq:gpt-oss-120b",
      tools: [{ type: "function", function: { name: "web_search", description: "Search", parameters: { type: "object" } } }],
      runTool,
      onActivity,
    });

    expect(result.text).toBe("51");
    expect(runTool).toHaveBeenCalledOnce();
    expect(onActivity.mock.calls.map(([label]) => label)).toEqual(["Searching the web", "Thinking"]);
  });
});