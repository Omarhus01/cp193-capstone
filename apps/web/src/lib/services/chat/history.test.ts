import { describe, expect, it } from "vitest";
import type { SavedMessage } from "@/lib/domain/chat";
import { DECLINED_IN_HISTORY, HISTORY_CHARS, answerText, historyFrom, turnsFrom } from "./history";
import { parseSavedAnswer, savedAnswerOf } from "./saved-answer";

const paragraphs = [
  {
    segments: [
      { kind: "text" as const, text: "Placeholder " },
      { kind: "quran" as const, textAr: "ابت ثجح", ref: "1:1", href: "/surah/1#verse-1-1" },
      { kind: "text" as const, text: ", see " },
      { kind: "verse" as const, ref: "2:3", surah: 2, ayah: 3 },
    ],
    sources: [],
  },
  { segments: [{ kind: "text" as const, text: "Second placeholder." }], sources: [] },
];

let id = 0;
function message(role: SavedMessage["role"], text: string, extra: Partial<SavedMessage> = {}) {
  id += 1;
  return {
    id,
    role,
    text,
    span: "1:1-7",
    sources: null,
    outcome: role === "assistant" ? ("answered" as const) : null,
    logId: role === "assistant" ? id : null,
    createdAt: "2026-12-08T00:00:00Z",
    ...extra,
  } satisfies SavedMessage;
}

const answered = (text: string) =>
  message("assistant", text, {
    sources: savedAnswerOf([{ segments: [{ kind: "text", text }], sources: [] }]),
  });
const declined = () => message("assistant", "", { outcome: "declined" });

describe("answerText", () => {
  it("writes an answer as plain text, quotes and verse numbers as the model writes them", () => {
    expect(answerText(paragraphs)).toBe(
      "Placeholder ﴿ابت ثجح﴾ (1:1), see (2:3)\n\nSecond placeholder.",
    );
  });
});

describe("turnsFrom", () => {
  it("pairs each question with the answer saved after it", () => {
    const turns = turnsFrom([
      message("user", "First?", { span: "1:1-7" }),
      answered("First answer."),
      message("user", "Second?", { span: null }),
      declined(),
    ]);
    expect(turns.map((t) => [t.question, t.about, t.answer.kind])).toEqual([
      ["First?", "1:1-7", "answered"],
      ["Second?", null, "declined"],
    ]);
    expect(turns[0].answer).toMatchObject({ kind: "answered", logId: expect.any(Number) });
  });

  it("shows a saved answer that isn't a real one as declined", () => {
    const turns = turnsFrom([
      message("user", "Q?"),
      message("assistant", "x", { sources: { paragraphs: [{ segments: [{ kind: "html" }] }] } }),
    ]);
    expect(turns[0].answer).toEqual({ kind: "declined" });
  });
});

describe("historyFrom", () => {
  it("gives the last three questions with their answers, oldest first", () => {
    const messages = [1, 2, 3, 4].flatMap((n) => [
      message("user", `Question ${n}?`),
      answered(`Answer ${n}.`),
    ]);
    expect(historyFrom(messages)).toEqual([
      { role: "user", content: "Question 2?" },
      { role: "assistant", content: "Answer 2." },
      { role: "user", content: "Question 3?" },
      { role: "assistant", content: "Answer 3." },
      { role: "user", content: "Question 4?" },
      { role: "assistant", content: "Answer 4." },
    ]);
  });

  it("notes a declined answer, and cuts long messages", () => {
    const long = "x".repeat(HISTORY_CHARS + 10);
    expect(historyFrom([message("user", long), declined()])).toEqual([
      { role: "user", content: `${"x".repeat(HISTORY_CHARS)}…` },
      { role: "assistant", content: DECLINED_IN_HISTORY },
    ]);
  });

  it("is empty for a new conversation", () => {
    expect(historyFrom([])).toEqual([]);
  });
});

describe("saved answers", () => {
  it("reads back what was saved", () => {
    expect(parseSavedAnswer(savedAnswerOf(paragraphs))).toEqual(paragraphs);
  });

  it("refuses links that leave the site and sources that aren't web addresses", () => {
    const badLink = [
      {
        segments: [{ kind: "verse", ref: "2:3", surah: 2, ayah: 3, href: "https://x" }],
        sources: [],
      },
    ];
    expect(parseSavedAnswer({ paragraphs: badLink })).toBeNull();
    const badSource = [
      {
        segments: [{ kind: "text", text: "x" }],
        sources: [
          {
            number: 1,
            quoting: null,
            passage: { id: "p", source: { id: "s" }, url: "javascript:alert(1)" },
          },
        ],
      },
    ];
    expect(parseSavedAnswer({ paragraphs: badSource })).toBeNull();
    expect(parseSavedAnswer(null)).toBeNull();
  });
});
