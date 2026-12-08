import { describe, expect, it, vi } from "vitest";
import type { Passage, SurahContent, VerseRef } from "@/lib/domain/content";
import type {
  ProviderOutcome,
  QuestionToRead,
  ReaderQuestion,
  ReadQuestion,
  RetrievedPassage,
} from "@/lib/domain/qa";
import type { QuestionEnd, QuestionStart, StartResult } from "@/lib/data/question-log";

// The real modules behind the defaults talk to Supabase and the providers; these tests pass their
// own dependencies to createAsk instead.
vi.mock("@/lib/ai", () => ({ getRetrievalProvider: vi.fn() }));
vi.mock("@/lib/data/auth", () => ({ getActionUserId: vi.fn() }));
vi.mock("@/lib/data/content", () => ({
  getVerseTexts: vi.fn(),
  getSurahContent: vi.fn(),
  getPassages: vi.fn(),
}));
vi.mock("@/lib/services/surah-list", () => ({ loadSurahLinks: vi.fn() }));
vi.mock("@/lib/data/question-log", () => ({
  beginQuestion: vi.fn(),
  finishQuestion: vi.fn(),
  reportQuestion: vi.fn(),
}));

const { createAsk } = await import("./ask");
const { createAnswerCache } = await import("./cache");
const { plainSpelling, tanzilLookup, tanzilWords } = await import("./test-tanzil");

const tanzil = tanzilLookup(1);
const verse6 = tanzilWords(tanzil, "1:6");

const trace = { model: "qwen/qwen3-32b", searchQuery: "q", searchMs: 1500, passageCount: 2 };

function retrieved(id: string): RetrievedPassage {
  return {
    id,
    bookId: 42,
    bookName: "تفسير السعدي = تيسير الكريم الرحمن",
    author: "السعدي",
    category: "التفسير",
    partTitle: "تفسير السعدي = تيسير الكريم الرحمن",
    startPageId: 314,
    pages: [39, 39],
    textAr: "[Book text removed.]",
  };
}

const draft = (text: string, cites = ["P1"]): ProviderOutcome => ({
  kind: "draft",
  paragraphs: [{ text, cites }],
  approved: [],
  passages: [retrieved("a"), retrieved("b")],
  trace,
});

/** An ask function whose provider answers with `outcomes`, in order, and records everything. */
function setup({
  outcomes = [draft("Placeholder paragraph.")],
  start = { status: "ok", id: 7 } as StartResult,
  userId = "user-1" as string | null,
  surahContent = (async () => null) as (surah: number) => Promise<SurahContent | null>,
  passages = (async () => []) as (ids: readonly string[]) => Promise<Passage[]>,
  read = (async (q: QuestionToRead) => ({
    ok: true,
    searchQuery: q.text,
    translated: false,
    verses: [],
  })) as (q: QuestionToRead) => Promise<ReadQuestion>,
} = {}) {
  const queue = [...outcomes];
  const asked: ReaderQuestion[] = [];
  const reads: QuestionToRead[] = [];
  const begun: QuestionStart[] = [];
  const finished: [number, QuestionEnd][] = [];
  const loaded: VerseRef[][] = [];
  let time = 1000;
  const ask = createAsk({
    userId: async () => userId,
    provider: () => ({
      async read(question) {
        reads.push(question);
        return read(question);
      },
      async answer(question) {
        asked.push(question);
        const next = queue.shift();
        if (!next) throw new Error("no more outcomes");
        return next;
      },
    }),
    verseTexts: async (refs) => {
      loaded.push([...refs]);
      return refs.flatMap(({ surah, ayah }) => {
        const textAr = tanzil.get(`${surah}:${ayah}`);
        return textAr ? [{ surah, ayah, textAr }] : [];
      });
    },
    surahContent,
    passages,
    surahNames: async () => [{ number: 1, names: ["الفاتحة", "Al-Fatiha", "알파티하"] }],
    // Each question gets the next row: 7, 8…
    begin: async (s) => {
      begun.push(s);
      return start.status === "ok" ? { status: "ok", id: start.id + begun.length - 1 } : start;
    },
    finish: async (id, end) => {
      finished.push([id, end]);
      return true;
    },
    cache: createAnswerCache(),
    now: () => (time += 100),
  });
  return { ask, asked, begun, finished, loaded, reads };
}

const input = {
  target: { kind: "section" as const, span: "1:6-7" },
  locale: "en",
  question: "  What is the path  here? ",
  history: [],
};

describe("asking a question", () => {
  it("answers with chips, logs the question and gives the provider the span's Tanzil text", async () => {
    const { ask, asked, begun, finished } = setup();
    const result = await ask(input);

    expect(result.kind).toBe("answered");
    if (result.kind !== "answered") return;
    expect(result.paragraphs).toHaveLength(1);
    expect(result.paragraphs[0].segments).toEqual([
      { kind: "text", text: "Placeholder paragraph." },
    ]);
    expect(result.paragraphs[0].sources.map((s) => [s.number, s.passage.url])).toEqual([
      [1, "https://shamela.ws/book/42/314"],
    ]);

    expect(begun).toEqual([
      { span: "1:6-7", locale: "en", question: "What is the path here?", cached: false },
    ]);
    expect(asked[0]).toMatchObject({
      spans: [{ surah: 1, from: 6, to: 7 }],
      text: "What is the path here?",
      searchQuery: "What is the path here?",
      language: "en",
      history: [],
    });
    expect(result.about).toBe("1:6-7");
    expect(asked[0].verses.map((v) => v.textAr)).toEqual([tanzil.get("1:6"), tanzil.get("1:7")]);
    expect(finished).toEqual([
      [
        7,
        {
          outcome: "answered",
          reason: null,
          model: "qwen/qwen3-32b",
          searchQuery: "q",
          searchMs: 1500,
          passageCount: 2,
          totalMs: expect.any(Number),
        },
      ],
    ]);
  });

  it("gives the provider the section's approved explanation, or none when it can't be loaded", async () => {
    const section = (from: number, to: number) => ({
      start: { surah: 1, ayah: from, word: null },
      end: { surah: 1, ayah: to, word: null },
    });
    const content = {
      readingSections: [
        {
          position: 1,
          span: section(6, 7),
          explanation: {
            id: "e",
            kind: "reading_section",
            span: section(6, 7),
            parts: {
              wordMeanings: [],
              background: [],
              context: [{ text: { en: "[Placeholder point.]", ko: null }, citations: [] }],
              relatedVerses: [],
            },
            contextLinks: [],
            passageIds: [],
          },
        },
      ],
    } as unknown as SurahContent;
    const requested: number[] = [];
    const withContent = setup({
      surahContent: async (surah) => {
        requested.push(surah);
        return content;
      },
    });
    expect((await withContent.ask(input)).kind).toBe("answered");
    expect(requested).toEqual([1]);
    expect(withContent.asked[0].explanation).toEqual([
      { text: "[Placeholder point.]", english: null, verse: null },
    ]);

    const failing = setup({
      surahContent: async () => {
        throw new Error("database down");
      },
    });
    expect((await failing.ask(input)).kind).toBe("answered");
    expect(failing.asked[0].explanation).toEqual([]);
  });

  it("gives the provider the passages the explanation cites, and shows them as on the surah page", async () => {
    const section = {
      start: { surah: 1, ayah: 6, word: null },
      end: { surah: 1, ayah: 7, word: null },
    };
    const content = {
      readingSections: [
        {
          position: 1,
          span: section,
          explanation: {
            id: "e",
            kind: "reading_section",
            span: section,
            parts: {
              wordMeanings: [],
              background: [],
              context: [
                {
                  text: { en: "[Placeholder point.]", ko: null },
                  citations: [{ passageId: "book-1-2", quoting: null }],
                },
              ],
              relatedVerses: [],
            },
            contextLinks: [],
            passageIds: [],
          },
        },
      ],
    } as unknown as SurahContent;
    const cited: Passage = {
      id: "book-1-2",
      source: {
        id: "book",
        titleAr: null,
        titleEn: "[Placeholder book]",
        author: "[Placeholder author]",
        edition: null,
        type: "tafsir",
      },
      volume: "1",
      page: "2",
      verse: null,
      textAr: null,
      summary: { en: null, ko: null },
      url: "https://shamela.ws/book/1/2",
    };
    const requested: string[][] = [];
    const { ask, asked } = setup({
      surahContent: async () => content,
      passages: async (ids) => {
        requested.push([...ids]);
        return [cited];
      },
    });
    await ask(input);
    expect(requested).toEqual([["book-1-2"]]);
    expect(asked[0].approvedPassages).toEqual([
      {
        passage: cited,
        text: "Points of the approved explanation that cite this passage:\n- [Placeholder point.]",
      },
    ]);

    // P1 is the approved passage, P2 the search's first.
    const passing = setup({
      outcomes: [
        {
          kind: "draft",
          paragraphs: [{ text: "Placeholder paragraph.", cites: ["P1", "P2"] }],
          approved: [{ passage: cited, text: "[Placeholder passage text.]" }],
          passages: [retrieved("a"), retrieved("b")],
          trace,
        },
      ],
      surahContent: async () => content,
      passages: async () => [cited],
    });
    const answered = await passing.ask(input);
    expect(answered.kind).toBe("answered");
    if (answered.kind !== "answered") return;
    expect(answered.paragraphs[0].sources.map((s) => [s.number, s.passage])).toEqual([
      [1, cited],
      [2, expect.objectContaining({ id: "athars:a" })],
    ]);
  });

  it("answers from the search alone when the cited passages can't be loaded", async () => {
    const content = {
      readingSections: [
        {
          position: 1,
          span: {
            start: { surah: 1, ayah: 6, word: null },
            end: { surah: 1, ayah: 7, word: null },
          },
          explanation: {
            id: "e",
            kind: "reading_section",
            span: {
              start: { surah: 1, ayah: 6, word: null },
              end: { surah: 1, ayah: 7, word: null },
            },
            parts: {
              wordMeanings: [],
              background: [],
              context: [
                {
                  text: { en: "[Placeholder point.]", ko: null },
                  citations: [{ passageId: "book-1-2", quoting: null }],
                },
              ],
              relatedVerses: [],
            },
            contextLinks: [],
            passageIds: [],
          },
        },
      ],
    } as unknown as SurahContent;
    const { ask, asked } = setup({
      surahContent: async () => content,
      passages: async () => {
        throw new Error("database down");
      },
    });
    expect((await ask(input)).kind).toBe("answered");
    expect(asked[0].approvedPassages).toEqual([]);
  });

  it("answers a repeated question from the cache, without the provider, and logs it as cached", async () => {
    const { ask, asked, begun, finished } = setup();
    const first = await ask(input);
    const second = await ask({ ...input, question: "what is the path here?" });
    // The same answer, reported on the second question's own row.
    expect(first).toMatchObject({ kind: "answered", logId: 7 });
    expect(second).toEqual({ ...first, logId: 8 });
    expect(asked).toHaveLength(1);
    expect(begun.map((b) => b.cached)).toEqual([false, true]);
    expect(finished[1][1].outcome).toBe("answered");
  });

  it("shows a Quran quote in Tanzil's words", async () => {
    const { ask } = setup({
      outcomes: [draft(`Placeholder ﴿${plainSpelling(verse6)}﴾ (1:6).`)],
    });
    const result = await ask(input);
    expect(result.kind === "answered" && result.paragraphs[0].segments[1]).toEqual({
      kind: "quran",
      textAr: verse6.join(" "),
      ref: "1:6",
      href: "/surah/1#verse-1-6",
    });
  });

  it("loads a quoted verse outside the span to check the quote", async () => {
    const { ask, loaded } = setup({
      outcomes: [draft(`Placeholder ﴿${plainSpelling(tanzilWords(tanzil, "1:2"))}﴾ (1:2).`)],
    });
    expect((await ask(input)).kind).toBe("answered");
    expect(loaded[1]).toEqual([{ surah: 1, ayah: 2 }]);
  });

  it("declines a draft that fails the check, logs why, and doesn't cache it", async () => {
    const { ask, asked, finished } = setup({
      outcomes: [draft("Placeholder about God."), draft("Placeholder about God.")],
    });
    expect(await ask(input)).toEqual({ kind: "declined", logId: 7, about: "1:6-7" });
    expect(finished[0][1]).toMatchObject({ outcome: "declined", reason: "bannedTerm" });
    await ask(input);
    expect(asked).toHaveLength(2);
  });

  it("declines when the model or the search finds no support, and caches that", async () => {
    for (const kind of ["cannotAnswer", "noPassages"] as const) {
      const { ask, asked, finished } = setup({ outcomes: [{ kind, trace }] });
      expect(await ask(input)).toMatchObject({ kind: "declined", logId: 7 });
      expect(finished[0][1]).toMatchObject({ outcome: "declined", reason: kind });
      expect(await ask(input)).toMatchObject({ kind: "declined", logId: 8 });
      expect(asked).toHaveLength(1);
    }
  });

  it("says to try again shortly when a limit is reached, without calling the provider", async () => {
    for (const status of ["reader_limit", "busy"] as const) {
      const { ask, asked } = setup({ start: { status } });
      expect(await ask(input)).toEqual({ kind: "limited" });
      expect(asked).toHaveLength(0);
    }
    const { ask } = setup({ outcomes: [{ kind: "busy", trace }] });
    expect(await ask(input)).toEqual({ kind: "limited" });
  });

  it("says the sources can't be reached when the provider or the log fails", async () => {
    const down = setup({ outcomes: [{ kind: "unavailable", trace }] });
    expect(await down.ask(input)).toEqual({ kind: "unavailable" });
    expect(down.finished[0][1]).toMatchObject({ outcome: "unavailable" });

    const noLog = setup({ start: { status: "error" } });
    expect(await noLog.ask(input)).toEqual({ kind: "unavailable" });
    expect(noLog.asked).toHaveLength(0);

    const thrown = setup({ outcomes: [] });
    expect(await thrown.ask(input)).toEqual({ kind: "unavailable" });
    expect(thrown.finished[0][1]).toMatchObject({ outcome: "unavailable", reason: "error" });
  });

  it("refuses a reader who isn't logged in, before anything is logged", async () => {
    const { ask, begun } = setup({ userId: null });
    expect(await ask(input)).toEqual({ kind: "invalid", problem: "notLoggedIn" });
    expect(begun).toHaveLength(0);
  });

  it("refuses a question that is too short or too long, or a bad span or language", async () => {
    const { ask, begun } = setup();
    expect(await ask({ ...input, question: " a " })).toEqual({
      kind: "invalid",
      problem: "tooShort",
    });
    expect(await ask({ ...input, question: "x".repeat(501) })).toEqual({
      kind: "invalid",
      problem: "tooLong",
    });
    expect(await ask({ ...input, target: { kind: "section", span: "1:7-1" } })).toEqual({
      kind: "invalid",
      problem: "badRequest",
    });
    expect(await ask({ ...input, locale: "fr" })).toEqual({
      kind: "invalid",
      problem: "badRequest",
    });
    expect(begun).toHaveLength(0);
  });
});

describe("one engine for both places to ask (ADR 0033)", () => {
  it("answers in the question's language, whatever the page's", async () => {
    const { ask, asked, begun } = setup({
      read: async () => ({
        ok: true,
        searchQuery: "[Placeholder translated question]",
        translated: true,
        verses: [],
      }),
    });
    await ask({ ...input, locale: "en", question: "[자리표시] 이 길은 무엇인가요?" });
    expect(asked[0]).toMatchObject({
      language: "ko",
      searchQuery: "[Placeholder translated question]",
    });
    // The page's language is still what the log records.
    expect(begun[0].locale).toBe("en");

    const english = setup();
    await english.ask({ ...input, locale: "ko" });
    expect(english.asked[0].language).toBe("en");
  });

  it("sends a follow-up's history to the read step and the provider, and never caches it", async () => {
    const history = [
      { role: "user" as const, content: "[Placeholder earlier question]" },
      { role: "assistant" as const, content: "[Placeholder earlier answer]" },
    ];
    const { ask, asked, reads, begun } = setup({
      outcomes: [draft("Placeholder paragraph."), draft("Placeholder paragraph.")],
    });
    await ask({ ...input, history });
    await ask({ ...input, history });
    expect(reads[0].history).toEqual(history);
    expect(asked[0].history).toEqual(history);
    expect(asked).toHaveLength(2);
    expect(begun.map((b) => b.cached)).toEqual([false, false]);
  });

  it("answers a general question about verses it names, by number or by surah name", async () => {
    const { ask, asked, begun } = setup();
    const result = await ask({
      ...input,
      target: { kind: "general" },
      question: "What do 1:2 and Al-Fatiha 5 say?",
    });
    expect(begun[0].span).toBe("general");
    expect(asked[0].spans).toEqual([
      { surah: 1, from: 2, to: 2 },
      { surah: 1, from: 5, to: 5 },
    ]);
    expect(asked[0].verses.map((v) => v.ayah)).toEqual([2, 5]);
    expect(result).toMatchObject({ kind: "answered", about: "1:2" });
  });

  it("uses the verses the read step's model found, when they exist", async () => {
    const { ask, asked } = setup({
      read: async (q) => ({
        ok: true,
        searchQuery: q.text,
        translated: false,
        verses: ["1:3", "1:99", "nonsense"],
      }),
    });
    await ask({ ...input, target: { kind: "general" }, question: "[Placeholder named verse]" });
    expect(asked[0].spans).toEqual([{ surah: 1, from: 3, to: 3 }]);
  });

  it("asks a general question with no verse without any", async () => {
    const { ask, asked } = setup();
    const result = await ask({ ...input, target: { kind: "general" } });
    expect(asked[0].spans).toEqual([]);
    expect(asked[0].verses).toEqual([]);
    expect(result).toMatchObject({ kind: "answered", about: null });
  });

  it("doesn't add a named verse that is inside the section already", async () => {
    const { ask, asked } = setup();
    await ask({ ...input, question: "What does 1:6 mean?" });
    expect(asked[0].spans).toEqual([{ surah: 1, from: 6, to: 7 }]);
  });

  it("gives a named verse its section's approved explanation", async () => {
    const section = {
      start: { surah: 1, ayah: 1, word: null },
      end: { surah: 1, ayah: 4, word: null },
    };
    const content = {
      readingSections: [
        {
          position: 1,
          span: section,
          explanation: {
            id: "e",
            kind: "reading_section",
            span: section,
            parts: {
              wordMeanings: [],
              background: [],
              context: [{ text: { en: "[Placeholder point.]", ko: null }, citations: [] }],
              relatedVerses: [],
            },
            contextLinks: [],
            passageIds: [],
          },
        },
      ],
    } as unknown as SurahContent;
    const { ask, asked } = setup({ surahContent: async () => content });
    await ask({ ...input, target: { kind: "general" }, question: "What does 1:3 say?" });
    expect(asked[0].explanation).toEqual([
      { text: "[Placeholder point.]", english: null, verse: null },
    ]);
  });

  it("links another verse the answer names when the site has it, and declines one that doesn't exist", async () => {
    const { ask } = setup({ outcomes: [draft("Placeholder, see (1:2).")] });
    const result = await ask(input);
    expect(result.kind === "answered" && result.paragraphs[0].segments).toEqual([
      { kind: "text", text: "Placeholder, see " },
      { kind: "verse", ref: "1:2", surah: 1, ayah: 2, href: "/surah/1#verse-1-2" },
      { kind: "text", text: "." },
    ]);

    // Surah 2 isn't in this test's Tanzil text: named, but not linked.
    const offSite = setup({ outcomes: [draft("Placeholder, see (2:3).")] });
    const unlinked = await offSite.ask(input);
    expect(unlinked.kind === "answered" && unlinked.paragraphs[0].segments[1]).toEqual({
      kind: "verse",
      ref: "2:3",
      surah: 2,
      ayah: 3,
    });

    const bad = setup({ outcomes: [draft("Placeholder, see (1:99).")] });
    expect((await bad.ask(input)).kind).toBe("declined");
    expect(bad.finished[0][1]).toMatchObject({ reason: "badVerseRef" });
  });

  it("declines a paragraph citing more than four passages", async () => {
    const { ask, finished } = setup({
      outcomes: [
        {
          kind: "draft",
          paragraphs: [{ text: "Placeholder.", cites: ["P1", "P2", "P3", "P4", "P5"] }],
          approved: [],
          passages: ["a", "b", "c", "d", "e"].map(retrieved),
          trace,
        },
      ],
    });
    expect((await ask(input)).kind).toBe("declined");
    expect(finished[0][1]).toMatchObject({ reason: "tooManyCitations" });
  });

  it("says the sources can't be reached when the read step fails", async () => {
    const { ask, asked, finished } = setup({
      read: async () => ({ ok: false, error: "unavailable" }),
    });
    expect(await ask(input)).toEqual({ kind: "unavailable" });
    expect(asked).toHaveLength(0);
    expect(finished[0][1]).toMatchObject({ outcome: "unavailable", reason: "unavailable" });

    const busy = setup({ read: async () => ({ ok: false, error: "busy" }) });
    expect(await busy.ask(input)).toEqual({ kind: "limited" });
  });
});
