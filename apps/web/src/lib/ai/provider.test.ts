import { describe, expect, it } from "vitest";
import type { ReaderQuestion } from "@/lib/domain/qa";
import { createAtharsClient } from "./athars";
import { fakeFetch, recorded, recordedReply, tanzilVerses } from "./fixtures/recorded";
import { createChatClient } from "./openrouter";
import { createRetrievalProvider, unconfiguredProvider } from "./provider";

const ATHARS = "https://athars.test/gateway/sources";
const OPENROUTER = "https://openrouter.test/api/v1/chat/completions";

const question: ReaderQuestion = {
  span: { surah: 1, from: 6, to: 7 },
  verses: tanzilVerses(1).slice(5, 7),
  text: "What is the path asked for here?",
  language: "en",
  explanation: [],
  approvedPassages: [],
};

type Body = { optimize?: boolean; query?: string; messages?: { content: string }[] };

/**
 * A provider whose searches answer from the recorded straight-path responses and whose model
 * replies with `replies`, in order (the first is the translation when the question is Korean).
 */
function providerWith({
  replies,
  search = ({ optimize }: Body) =>
    recorded(`athars-straight-path-${optimize ? "optimized" : "plain"}`),
}: {
  replies: (string | Response)[];
  search?: (body: Body) => unknown;
}) {
  const athars = fakeFetch(({ body }) => search(body as Body));
  const queue = [...replies];
  const chat = fakeFetch(() => {
    const next = queue.shift();
    return next instanceof Response ? next : recordedReply(next ?? null);
  });
  const provider = createRetrievalProvider({
    athars: createAtharsClient({ apiKey: "a", url: ATHARS, fetch: athars.fetch }),
    chat: createChatClient({ apiKey: "o", url: OPENROUTER, fetch: chat.fetch }),
  });
  return { provider, atharsCalls: athars.calls, chatCalls: chat.calls };
}

const answer = JSON.stringify({
  answerable: true,
  paragraphs: [{ text: "Placeholder paragraph.", passages: ["P1", "P2"] }],
});

describe("the retrieval provider", () => {
  it("searches both ways, gives the model the kept passages, and returns its draft", async () => {
    const { provider, atharsCalls, chatCalls } = providerWith({ replies: [answer] });
    const outcome = await provider.answer(question);

    expect(atharsCalls).toHaveLength(2);
    expect(atharsCalls.map((c) => (c.body as Body).query)).toEqual([
      `Quran 1:6-7: ${question.text}`,
      `Quran 1:6-7: ${question.text}`,
    ]);
    expect(chatCalls).toHaveLength(1);
    expect(outcome.kind).toBe("draft");
    if (outcome.kind !== "draft") return;
    expect(outcome.paragraphs).toEqual([{ text: "Placeholder paragraph.", cites: ["P1", "P2"] }]);
    expect(outcome.passages.length).toBeGreaterThan(0);
    expect(outcome.passages.length).toBeLessThanOrEqual(8);
    expect(outcome.trace).toMatchObject({
      model: "qwen/qwen3-32b",
      searchQuery: question.text,
      passageCount: outcome.passages.length,
    });
    // Only kept categories reach the model: no creed, fatwa or fiqh books.
    expect(outcome.passages.map((p) => p.category)).not.toContain("العقيدة");
    const prompt = (chatCalls[0].body as Body).messages![1].content;
    expect(prompt).toContain("[P1] ");
    expect(prompt).not.toContain("Approved explanation");
  });

  it("gives the model the section's approved explanation", async () => {
    const { provider, chatCalls } = providerWith({ replies: [answer] });
    await provider.answer({
      ...question,
      explanation: [{ text: "[Placeholder point.]", english: null, verse: null }],
    });
    const [system, user] = (chatCalls[0].body as Body).messages!;
    expect(user.content).toContain("Approved explanation of these verses");
    expect(user.content).toContain("- [Placeholder point.]");
    expect(system.content).toContain("must not contradict the approved explanation");
  });

  it("translates a Korean question before the search", async () => {
    const korean = { ...question, text: "여기서 구하는 길은 무엇인가요?", language: "ko" as const };
    const { provider, atharsCalls, chatCalls } = providerWith({
      replies: ["What is the path asked for here?", answer],
    });
    const outcome = await provider.answer(korean);
    expect(chatCalls).toHaveLength(2);
    expect((atharsCalls[0].body as Body).query).toBe(
      "Quran 1:6-7: What is the path asked for here?",
    );
    expect(outcome.trace.searchQuery).toBe("What is the path asked for here?");
  });

  it("passes on the model's decline", async () => {
    const { provider } = providerWith({
      replies: [JSON.stringify({ answerable: false, paragraphs: [] })],
    });
    expect((await provider.answer(question)).kind).toBe("cannotAnswer");
  });

  it("calls a reply that isn't the asked-for JSON malformed", async () => {
    const { provider } = providerWith({ replies: ["Here is my answer in prose."] });
    expect((await provider.answer(question)).kind).toBe("malformed");
  });

  it("still asks the model when the search finds nothing but the approved explanation cites passages", async () => {
    const { provider, chatCalls } = providerWith({
      replies: [answer],
      search: () => ({ sources: [] }),
    });
    const approved = {
      passage: {
        id: "placeholder-1-1",
        source: {
          id: "placeholder",
          titleAr: null,
          titleEn: "[Placeholder book]",
          author: "[Placeholder author]",
          edition: null,
          type: "tafsir" as const,
        },
        volume: null,
        page: "1",
        verse: null,
        textAr: null,
        summary: { en: null, ko: null },
        url: null,
      },
      text: "[Placeholder passage text.]",
    };
    const outcome = await provider.answer({
      ...question,
      explanation: [{ text: "[Placeholder point.]", english: null, verse: null }],
      approvedPassages: [approved],
    });
    expect(outcome).toMatchObject({
      kind: "draft",
      approved: [approved],
      passages: [],
      trace: { passageCount: 1 },
    });
    const user = (chatCalls[0].body as Body).messages![1].content;
    expect(user).toContain("[P1] [Placeholder book], [Placeholder author], pages 1");
  });

  it("declines to call the model when no passage is in a kept category", async () => {
    const { provider, chatCalls } = providerWith({
      replies: [answer],
      search: () => ({
        sources: [{ id: 1, book_name: "كتاب", category: "الفتاوى", text: "t" }],
      }),
    });
    expect(await provider.answer(question)).toMatchObject({
      kind: "noPassages",
      trace: { passageCount: 0 },
    });
    expect(chatCalls).toHaveLength(0);
  });

  it("reports a rate-limited search as busy and a failed model as unavailable", async () => {
    const limited = providerWith({
      replies: [answer],
      search: () => new Response("{}", { status: 429 }),
    });
    expect((await limited.provider.answer(question)).kind).toBe("busy");

    const failed = providerWith({ replies: [new Response("{}", { status: 503 })] });
    const outcome = await failed.provider.answer(question);
    expect(outcome.kind).toBe("unavailable");
    expect(outcome.trace.searchMs).not.toBeNull();
  });
});

describe("the provider without keys", () => {
  it("says the sources can't be reached", async () => {
    expect((await unconfiguredProvider.answer(question)).kind).toBe("unavailable");
  });
});
