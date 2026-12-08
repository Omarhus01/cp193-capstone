import { describe, expect, it } from "vitest";
import type { ReaderQuestion, RetrievedPassage } from "@/lib/domain/qa";
import { tanzilVerses } from "./fixtures/recorded";
import {
  ANSWER_SCHEMA,
  PASSAGE_CHARS,
  answerRules,
  buildAnswerMessages,
  passageLabel,
  spanLabel,
} from "./prompt";

const verses = tanzilVerses(1).slice(5, 7);
const question: ReaderQuestion = {
  span: { surah: 1, from: 6, to: 7 },
  verses,
  text: "What is the path asked for here?",
  language: "en",
};

function passage(id: string, textAr = "نص"): RetrievedPassage {
  return {
    id,
    bookId: 23619,
    bookName: "زاد المسير في علم التفسير",
    author: "ابن الجوزي",
    category: "التفسير",
    partTitle: "١",
    startPageId: 299,
    pages: [20, 21],
    textAr,
  };
}

describe("labels", () => {
  it("names passages P1, P2… and spans 1:6 or 1:6-7", () => {
    expect([0, 1, 7].map(passageLabel)).toEqual(["P1", "P2", "P8"]);
    expect(spanLabel({ surah: 1, from: 6, to: 6 })).toBe("1:6");
    expect(spanLabel({ surah: 1, from: 6, to: 7 })).toBe("1:6-7");
  });
});

describe("the answer rules", () => {
  it("asks for the page language", () => {
    expect(answerRules("en")).toContain("in English");
    expect(answerRules("ko")).toContain("in Korean");
  });

  it("carry the project's content rules", () => {
    const rules = answerRules("ko");
    expect(rules).toContain('write "Allah" in English and 알라 in Korean');
    expect(rules).toContain("never write 하나님");
    expect(rules).toContain("ﷺ");
    expect(rules).toContain("Leave out harsh or extreme lines");
    expect(rules).toContain("Do not mention that anything was left out");
    expect(rules).toContain('"answerable": false');
    expect(rules).toContain("﴿the Arabic words of the verse﴾ (1:6)");
  });
});

describe("buildAnswerMessages", () => {
  it("gives the verses' Tanzil text, the question and the labelled passages", () => {
    const [system, user] = buildAnswerMessages(
      question,
      [passage("a"), passage("b")],
      question.text,
    );
    expect(system).toEqual({ role: "system", content: answerRules("en") });
    expect(user.role).toBe("user");
    expect(user.content).toContain("Quran 1:6-7");
    expect(user.content).toContain(`(1:6) ${verses[0].textAr}`);
    expect(user.content).toContain(`(1:7) ${verses[1].textAr}`);
    expect(user.content).toContain(`Reader's question: ${question.text}`);
    expect(user.content).not.toContain("In English:");
    expect(user.content).toContain(
      "[P1] زاد المسير في علم التفسير, ابن الجوزي (التفسير), pages 20–21",
    );
    expect(user.content).toContain("[P2] ");
    expect(user.content).not.toContain("[P3]");
  });

  it("adds the English used for the search when the question was translated", () => {
    const korean = { ...question, text: "질문", language: "ko" as const };
    const [, user] = buildAnswerMessages(korean, [passage("a")], "The question");
    expect(user.content).toContain("Reader's question: 질문\nIn English: The question");
  });

  it("cuts long passages", () => {
    const long = "ب".repeat(PASSAGE_CHARS + 500);
    const [, user] = buildAnswerMessages(question, [passage("a", long)], question.text);
    expect(user.content).toContain(`${"ب".repeat(PASSAGE_CHARS)}…`);
    expect(user.content).not.toContain("ب".repeat(PASSAGE_CHARS + 1));
  });
});

describe("ANSWER_SCHEMA", () => {
  it("asks for answerable and paragraphs with their passages", () => {
    expect(ANSWER_SCHEMA.required).toEqual(["answerable", "paragraphs"]);
    expect(ANSWER_SCHEMA.properties.paragraphs.items.required).toEqual(["text", "passages"]);
  });
});
