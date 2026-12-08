import { describe, expect, it } from "vitest";
import { fakeFetch, recordedReply } from "./fixtures/recorded";
import { createChatClient } from "./openrouter";
import { containsHangul, searchQueryFor } from "./translate";

const URL_ = "https://openrouter.test/api/v1/chat/completions";
const KOREAN = "이 구절에서 이 단어는 무슨 뜻인가요?";

describe("containsHangul", () => {
  it("finds Korean in a question", () => {
    expect(containsHangul(KOREAN)).toBe(true);
    expect(containsHangul("What does qawwam mean? 뜻")).toBe(true);
    expect(containsHangul("What does qawwam mean?")).toBe(false);
    expect(containsHangul("ما معنى")).toBe(false);
  });
});

describe("searchQueryFor", () => {
  it("sends an English or Arabic question to the search as it is, without a model call", async () => {
    const { fetch, calls } = fakeFetch(() => recordedReply("unused"));
    const chat = createChatClient({ apiKey: "k", url: URL_, fetch });
    expect(await searchQueryFor(chat, "What does this word mean?")).toEqual({
      ok: true,
      query: "What does this word mean?",
      translated: false,
    });
    expect(calls).toHaveLength(0);
  });

  it("translates a Korean question to English first", async () => {
    const { fetch, calls } = fakeFetch(() =>
      recordedReply('"What does this word mean in this verse?"'),
    );
    const chat = createChatClient({ apiKey: "k", url: URL_, fetch });
    expect(await searchQueryFor(chat, KOREAN)).toEqual({
      ok: true,
      query: "What does this word mean in this verse?",
      translated: true,
    });
    const body = calls[0].body as {
      messages: { role: string; content: string }[];
      temperature: number;
    };
    expect(body.temperature).toBe(0);
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[0].content).toContain("into English");
    expect(body.messages[1]).toEqual({ role: "user", content: KOREAN });
  });

  it("passes on a failed or empty translation", async () => {
    const busy = fakeFetch(() => new Response("{}", { status: 429 }));
    expect(
      await searchQueryFor(createChatClient({ apiKey: "k", url: URL_, fetch: busy.fetch }), KOREAN),
    ).toEqual({ ok: false, error: "busy" });
    const empty = fakeFetch(() => recordedReply('  ""  '));
    expect(
      await searchQueryFor(
        createChatClient({ apiKey: "k", url: URL_, fetch: empty.fetch }),
        KOREAN,
      ),
    ).toEqual({ ok: false, error: "unavailable" });
  });
});
