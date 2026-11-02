import { describe, expect, it } from "vitest";
import { extractMemories, isSensitive } from "@/lib/nova.server";

describe("Nova memory rules", () => {
  it("refuses to treat passwords or API keys as memories", () => {
    expect(isSensitive("my password is hunter2")).toBe(true);
    expect(isSensitive("Here is my API key")).toBe(true);
    expect(isSensitive("I prefer concise answers")).toBe(false);
  });

  it("strips save tags from replies and keeps only safe memories", () => {
    const r = extractMemories(
      "Got it! [SAVE_MEMORY: user prefers concise answers] [SAVE_MEMORY: token is abc]",
    );
    expect(r.cleaned).toBe("Got it!");
    expect(r.memories).toEqual(["user prefers concise answers"]);
  });
});
