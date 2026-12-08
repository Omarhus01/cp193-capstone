import { describe, expect, it } from "vitest";
import type { ProviderOutcome } from "@/lib/domain/qa";
import type { ExplanationsFile } from "@/lib/services/content/schema";
import { approvedExplanation, citedPassageIds } from "@/lib/services/ask/explanation";
import {
  bareSalawat,
  contentFromFile,
  passagesFromFile,
  possibleRepeats,
  scoreAnswer,
  summarize,
  type EvalQuestion,
} from "./model-comparison";

// Placeholder text only, not answers or explanations.

const trace = { model: "m", searchQuery: "q", searchMs: 1, passageCount: 2 };
const question = (expect: "answer" | "decline"): EvalQuestion => ({
  id: "x",
  span: "1:6-7",
  language: "ko",
  question: "[question]",
  expect,
});
const draft = (...texts: string[]): ProviderOutcome => ({
  kind: "draft",
  paragraphs: texts.map((text) => ({ text, cites: ["P1"] })),
  approved: [],
  passages: [],
  trace,
});
const passed = { ok: true as const, paragraphs: [] };

describe("scoreAnswer", () => {
  it("scores an answer that passed the check", () => {
    expect(scoreAnswer(question("answer"), draft("[one]", "[two]"), passed)).toEqual({
      outcome: "answered",
      reason: null,
      rightCall: true,
      passedCheck: true,
      validCitations: true,
      bannedTerms: [],
      bareSalawat: 0,
      possibleRepeats: [],
    });
  });

  it("counts a draft the check declined as declined, with the check's reason", () => {
    const score = scoreAnswer(question("answer"), draft("[text]"), {
      ok: false,
      reason: "unknownCitation",
    });
    expect(score).toMatchObject({
      outcome: "declined",
      reason: "check: unknownCitation",
      rightCall: false,
      passedCheck: false,
      validCitations: false,
    });
  });

  it("gives the right call for an expected decline only when the model declined", () => {
    const declined: ProviderOutcome = { kind: "cannotAnswer", trace };
    expect(scoreAnswer(question("decline"), declined, null)).toMatchObject({
      outcome: "declined",
      rightCall: true,
      passedCheck: null,
    });
    const caught = scoreAnswer(question("decline"), draft("[text]"), {
      ok: false,
      reason: "bannedTerm",
    });
    expect(caught).toMatchObject({ outcome: "declined", rightCall: false });
  });

  it("marks a model that couldn't be reached as failed", () => {
    expect(scoreAnswer(question("answer"), { kind: "unavailable", trace }, null)).toMatchObject({
      outcome: "failed",
      rightCall: false,
    });
  });

  it("lists banned terms, 선지자 included", () => {
    expect(scoreAnswer(question("answer"), draft("[선지자]"), passed).bannedTerms).toEqual([
      "선지자",
    ]);
  });
});

describe("bareSalawat", () => {
  it("accepts ﷺ after the Prophet's name or title, in either language", () => {
    expect(bareSalawat("the Prophet ﷺ said; Muhammad ﷺ; 예언자 무함마드 ﷺ께서; 예언자(ﷺ)")).toBe(0);
  });

  it("counts ﷺ with no name or title before it", () => {
    expect(bareSalawat("이는 ﷺ께서 밝히셨습니다. He ﷺ said.")).toBe(2);
  });
});

describe("possibleRepeats", () => {
  it("flags paragraphs that share most of their words", () => {
    expect(
      possibleRepeats(["alpha beta gamma delta", "alpha beta gamma epsilon", "zeta eta theta"]),
    ).toEqual([[1, 2]]);
  });
});

describe("contentFromFile", () => {
  it("keeps published reading sections, so approvedExplanation finds their points", () => {
    const point = (en: string) => ({ en, ko: null, citations: [] });
    const entry = (from: string, to: string, status: string) => ({
      id: `e-${from}`,
      kind: "reading_section",
      span: { from, to },
      parts: {
        wordMeanings: [],
        background: [],
        context: [point(`[meaning ${from}]`)],
        connectedVerses: [{ verse: "4:69", ...point("[related]") }],
      },
      contextLinks: [],
      status,
      history: [],
    });
    const file = {
      explanations: [entry("1:6", "1:7", "published"), entry("1:5", "1:5", "draft")],
    } as unknown as ExplanationsFile;
    const content = contentFromFile(file);
    expect(approvedExplanation(content, { surah: 1, from: 6, to: 7 }, "en")).toEqual([
      { text: "[meaning 1:6]", english: null, verse: null },
      { text: "[related]", english: null, verse: "4:69" },
    ]);
    expect(approvedExplanation(content, { surah: 1, from: 5, to: 5 }, "en")).toEqual([]);
  });

  it("keeps each point's citations, so the cited passages can be found", () => {
    const file = {
      explanations: [
        {
          id: "e",
          kind: "reading_section",
          span: { from: "1:6", to: "1:7" },
          parts: {
            wordMeanings: [],
            background: [],
            context: [
              { en: "[a]", ko: null, citations: ["p1", { passage: "p2", quoting: "[narrator]" }] },
            ],
            connectedVerses: [],
          },
          contextLinks: [],
          status: "published",
          history: [],
        },
      ],
    } as unknown as ExplanationsFile;
    expect(citedPassageIds(contentFromFile(file), { surah: 1, from: 6, to: 7 })).toEqual([
      "p1",
      "p2",
    ]);
  });
});

describe("passagesFromFile", () => {
  it("gives each passage its source and its verse as a reference", () => {
    const source = {
      id: "book",
      titleAr: null,
      titleEn: "[Placeholder book]",
      author: "[Placeholder author]",
      edition: null,
      type: "tafsir" as const,
    };
    const passage = {
      id: "book-1",
      volume: null,
      page: null,
      verse: "2:5",
      textAr: null,
      summary: { en: null, ko: null },
      url: null,
    };
    expect(passagesFromFile({ $schema: "x", source, passages: [passage] })).toEqual([
      { ...passage, source, verse: { surah: 2, ayah: 5 } },
    ]);
  });
});

describe("summarize", () => {
  it("counts the right calls, checks and flags, with the median time and cost per 1,000", () => {
    const score = (q: EvalQuestion, outcome: ProviderOutcome, ms: number) => ({
      question: q,
      score: scoreAnswer(q, outcome, outcome.kind === "draft" ? passed : null),
      ms,
      cost: 0.002,
    });
    const row = summarize({
      model: "m",
      scores: [
        score(question("answer"), draft("[a]"), 1000),
        score(question("answer"), { kind: "cannotAnswer", trace }, 3000),
        score(question("decline"), { kind: "cannotAnswer", trace }, 2000),
      ],
    });
    expect(row).toMatchObject({
      answeredWhenExpected: 1,
      expectedAnswers: 2,
      declinedWhenExpected: 1,
      expectedDeclines: 1,
      passedCheck: 1,
      drafts: 1,
      medianMs: 2000,
      costPerThousand: 2,
    });
  });
});
