import { describe, expect, it } from "vitest";
import { fakeFetch, recordedReply } from "./fixtures/recorded";
import { createChatClient } from "./openrouter";
import { READ_SCHEMA, containsHangul, readQuestion, searchQueryFor } from "./translate";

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

describe("readQuestion (ADR 0033)", () => {
  const reply = (english: string, verses: string[] = []) =>
    recordedReply(JSON.stringify({ english, verses }));
  const chatWith = (respond: () => unknown) => {
    const fake = fakeFetch(respond);
    return {
      chat: createChatClient({ apiKey: "k", url: URL_, fetch: fake.fetch }),
      calls: fake.calls,
    };
  };

  it("reads every question, keeps an English one as it is, and returns the verses it names", async () => {
    const { chat, calls } = chatWith(() => reply("[ignored rewrite]", ["2:255"]));
    expect(await readQuestion(chat, { text: "What is Ayat al-Kursi about?", history: [] })).toEqual(
      {
        ok: true,
        searchQuery: "What is Ayat al-Kursi about?",
        translated: false,
        verses: ["2:255"],
      },
    );
    const body = calls[0].body as {
      messages: { role: string; content: string }[];
      response_format: { json_schema: { name: string; schema: unknown } };
    };
    expect(body.response_format.json_schema).toMatchObject({ name: "read", schema: READ_SCHEMA });
    expect(body.messages[0].content).toContain("Ayat al-Kursi is 2:255");
  });

  it("translates a Korean question and sends the earlier turns as messages", async () => {
    const history = [
      { role: "user" as const, content: "[Placeholder earlier question]" },
      { role: "assistant" as const, content: "[Placeholder earlier answer]" },
    ];
    const { chat, calls } = chatWith(() => reply('"What does this word mean?"'));
    expect(await readQuestion(chat, { text: KOREAN, history })).toEqual({
      ok: true,
      searchQuery: "What does this word mean?",
      translated: true,
      verses: [],
    });
    const body = calls[0].body as { messages: { role: string; content: string }[] };
    expect(body.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(body.messages[3].content).toBe(KOREAN);
  });

  it("still sends an English question to the search when the read fails, but not a Korean one", async () => {
    const down = chatWith(() => new Response("{}", { status: 503 }));
    expect(await readQuestion(down.chat, { text: "What is this?", history: [] })).toEqual({
      ok: true,
      searchQuery: "What is this?",
      translated: false,
      verses: [],
    });
    expect(await readQuestion(down.chat, { text: KOREAN, history: [] })).toEqual({
      ok: false,
      error: "unavailable",
    });
    const busy = chatWith(() => new Response("{}", { status: 429 }));
    expect(await readQuestion(busy.chat, { text: KOREAN, history: [] })).toEqual({
      ok: false,
      error: "busy",
    });
    const prose = chatWith(() => recordedReply("Not JSON"));
    expect((await readQuestion(prose.chat, { text: KOREAN, history: [] })).ok).toBe(false);
    const empty = chatWith(() => reply("  "));
    expect((await readQuestion(empty.chat, { text: KOREAN, history: [] })).ok).toBe(false);
  });
});
