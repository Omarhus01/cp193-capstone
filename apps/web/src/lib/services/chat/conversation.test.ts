import { describe, expect, it, vi } from "vitest";
import type { Conversation, NewMessage, SavedMessage } from "@/lib/domain/chat";
import type { AskInput } from "@/lib/services/ask/ask";
import type { AskResult } from "@/lib/services/ask/types";

// The real modules behind the defaults talk to Supabase and the providers; these tests pass their
// own dependencies to createChat instead.
vi.mock("@/lib/data/auth", () => ({ getActionUserId: vi.fn() }));
vi.mock("@/lib/data/conversations", () => ({
  addMessages: vi.fn(),
  createConversation: vi.fn(),
  deleteConversation: vi.fn(),
  getConversation: vi.fn(),
  getMessages: vi.fn(),
  latestSectionConversation: vi.fn(),
  listConversations: vi.fn(),
  updateConversation: vi.fn(),
}));
vi.mock("@/lib/services/ask/ask", () => ({ askQuestion: vi.fn() }));
vi.mock("@/lib/services/surah-list", () => ({ loadSurahLinks: vi.fn() }));

const { createChat, isId, titleFrom } = await import("./conversation");

const ID = "0b9f4a52-3c1e-4d8f-9a7b-2e6c5d4f3a21";
const paragraphs = [{ segments: [{ kind: "text" as const, text: "Placeholder." }], sources: [] }];

function setup({
  results = [{ kind: "answered", paragraphs, logId: 7, about: "2:1-5" }] as AskResult[],
  conversation = null as Conversation | null,
  messages = [] as SavedMessage[],
  created = ID as string | null,
  saves = true,
} = {}) {
  const asked: AskInput[] = [];
  const added: [string, NewMessage[]][] = [];
  const createdWith: unknown[] = [];
  const updated: [string, unknown][] = [];
  const queue = [...results];
  const chat = createChat({
    userId: async () => "reader",
    ask: async (input) => {
      asked.push(input);
      return queue.shift()!;
    },
    getConversation: async (id) => (conversation?.id === id ? conversation : null),
    getMessages: async () => messages,
    createConversation: async (start) => {
      createdWith.push(start);
      return created;
    },
    addMessages: async (id, rows) => {
      added.push([id, [...rows]]);
      return saves;
    },
    updateConversation: async (id, change) => {
      updated.push([id, change]);
      return true;
    },
  });
  return { chat, asked, added, createdWith, updated };
}

const section = { kind: "section" as const, span: "2:1-5" };
const sectionConversation: Conversation = {
  id: ID,
  target: "section",
  surah: 2,
  span: "2:1-5",
  title: "Earlier?",
  createdAt: "",
  updatedAt: "",
};

describe("asking in a conversation", () => {
  it("starts a section conversation with the first question and saves the turn", async () => {
    const { chat, asked, added, createdWith } = setup();
    const outcome = await chat({
      conversationId: null,
      target: section,
      locale: "en",
      question: " What is this about? ",
    });
    expect(asked[0]).toEqual({
      target: section,
      locale: "en",
      question: " What is this about? ",
      history: [],
    });
    expect(createdWith).toEqual([
      { target: "section", surah: 2, span: "2:1-5", title: "What is this about?" },
    ]);
    expect(added[0][1]).toEqual([
      {
        role: "user",
        text: "What is this about?",
        span: "2:1-5",
        sources: null,
        outcome: null,
        logId: null,
      },
      {
        role: "assistant",
        text: "Placeholder.",
        span: "2:1-5",
        sources: { paragraphs },
        outcome: "answered",
        logId: 7,
      },
    ]);
    expect(outcome).toEqual({
      kind: "turn",
      conversationId: ID,
      turn: {
        key: "new-7",
        question: "What is this about?",
        about: "2:1-5",
        answer: { kind: "answered", paragraphs, logId: 7 },
      },
    });
  });

  it("starts a general conversation from the Chat page", async () => {
    const { chat, createdWith } = setup({
      results: [{ kind: "declined", logId: 3, about: null }],
    });
    const outcome = await chat({
      conversationId: null,
      target: { kind: "general" },
      locale: "ko",
      question: "x".repeat(80),
    });
    expect(createdWith).toEqual([
      { target: "general", surah: null, span: null, title: titleFrom("x".repeat(80)) },
    ]);
    expect(outcome).toMatchObject({ kind: "turn", turn: { answer: { kind: "declined" } } });
  });

  it("sends a follow-up with the conversation's history, and widens its verses", async () => {
    const messages: SavedMessage[] = [
      {
        id: 1,
        role: "user",
        text: "Earlier?",
        span: "2:1-5",
        sources: null,
        outcome: null,
        logId: null,
        createdAt: "",
      },
      {
        id: 2,
        role: "assistant",
        text: "Earlier answer.",
        span: "2:1-5",
        sources: {
          paragraphs: [{ segments: [{ kind: "text", text: "Earlier answer." }], sources: [] }],
        },
        outcome: "answered",
        logId: 5,
        createdAt: "",
      },
    ];
    const { chat, asked, createdWith, updated, added } = setup({
      conversation: sectionConversation,
      messages,
      results: [{ kind: "answered", paragraphs, logId: 8, about: "2:6-20" }],
    });
    await chat({
      conversationId: ID,
      target: { kind: "section", span: "2:6-20" },
      locale: "en",
      question: "And then?",
    });
    expect(asked[0].history).toEqual([
      { role: "user", content: "Earlier?" },
      { role: "assistant", content: "Earlier answer." },
    ]);
    expect(createdWith).toEqual([]);
    expect(added[0][0]).toBe(ID);
    expect(updated).toEqual([[ID, { span: "2:1-20" }]]);
  });

  it("doesn't save a question stopped by a limit or an outage", async () => {
    for (const result of [{ kind: "limited" }, { kind: "unavailable" }] as AskResult[]) {
      const { chat, added, createdWith } = setup({ results: [result] });
      expect(
        await chat({ conversationId: null, target: section, locale: "en", question: "Q?" }),
      ).toEqual(result);
      expect(added).toEqual([]);
      expect(createdWith).toEqual([]);
    }
  });

  it("still shows an answer it couldn't save", async () => {
    const { chat } = setup({ saves: false });
    expect(
      await chat({ conversationId: null, target: section, locale: "en", question: "Q?" }),
    ).toMatchObject({ kind: "unsaved", turn: { question: "Q?" } });
  });

  it("refuses a conversation that isn't the reader's, a bad id, or another surah's questions", async () => {
    const missing = setup();
    expect(
      await missing.chat({ conversationId: ID, target: section, locale: "en", question: "Q?" }),
    ).toEqual({ kind: "invalid", problem: "badRequest" });
    expect(missing.asked).toEqual([]);

    expect(
      await missing.chat({
        conversationId: "1; drop",
        target: section,
        locale: "en",
        question: "Q?",
      }),
    ).toEqual({ kind: "invalid", problem: "badRequest" });

    const other = setup({ conversation: sectionConversation });
    for (const target of [
      { kind: "section" as const, span: "3:1-5" },
      { kind: "general" as const },
    ]) {
      expect(
        await other.chat({ conversationId: ID, target, locale: "en", question: "Q?" }),
      ).toEqual({ kind: "invalid", problem: "badRequest" });
    }
    expect(other.asked).toEqual([]);
  });
});

describe("conversation helpers", () => {
  it("titles a conversation with the start of its first question", () => {
    expect(titleFrom("Short?")).toBe("Short?");
    expect(titleFrom("x".repeat(80))).toBe(`${"x".repeat(59)}…`);
  });

  it("knows a conversation id", () => {
    expect(isId(ID)).toBe(true);
    expect(isId("not-an-id")).toBe(false);
  });
});
