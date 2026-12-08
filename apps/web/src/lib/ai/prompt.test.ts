import { describe, expect, it } from "vitest";
import type { ApprovedPassage, ReaderQuestion, RetrievedPassage } from "@/lib/domain/qa";
import { tanzilVerses } from "./fixtures/recorded";
import { KOREAN_TERMS, termLine } from "./korean-terms";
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
  spans: [{ surah: 1, from: 6, to: 7 }],
  verses,
  text: "What is the path asked for here?",
  searchQuery: "What is the path asked for here?",
  language: "en",
  explanation: [],
  approvedPassages: [],
  history: [],
};

/** A passage the approved explanation cites, as the surah page's source record. */
function approvedPassage(id: string, text: string): ApprovedPassage {
  return {
    passage: {
      id,
      source: {
        id: "qurtubi",
        titleAr: "الجامع لأحكام القرآن",
        titleEn: "Al-Jāmiʿ li-Aḥkām al-Qurʾān",
        author: "al-Qurṭubī",
        edition: null,
        type: "tafsir",
      },
      volume: "5",
      page: "168–170",
      verse: null,
      textAr: null,
      summary: { en: null, ko: null },
      url: null,
    },
    text,
  };
}

const approved = [
  { text: "[Placeholder meaning.]", english: null, verse: null },
  { text: "[Placeholder related verse.]", english: null, verse: "4:69" },
];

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
    expect(rules).toContain("do not repeat the same point in more than one paragraph");
    expect(rules).toContain("In Korean, a prophet is 예언자, never 선지자.");
    expect(rules).toContain("Always write his name or title before ﷺ");
    expect(rules).toContain("never ﷺ on its own");
  });

  it("ask the model to say who said each thing, never putting a hadith or a scholar's words to Allah", () => {
    const rules = answerRules("ko");
    expect(rules).toContain("9. Say who said each thing.");
    expect(rules).toContain("A verse of the Quran is Allah's words.");
    expect(rules).toContain("name the narrator when the passage gives one");
    expect(rules).toContain("Never attribute a hadith or a scholar's words to Allah.");
    expect(rules).toContain("say that it is a hadith qudsi");
  });

  it("ask the model to cite only the passages a paragraph uses, and to say when a report is weak", () => {
    const rules = answerRules("en");
    expect(rules).toContain("only the passages that paragraph actually uses");
    expect(rules).toContain("a passage the paragraph does not use is not listed");
    expect(rules).toContain(
      "10. When the approved explanation or a passage says a report is weak or lacks a full chain of narrators, say so",
    );
  });

  it("give every Korean term decision to Korean answers, and none to English ones", () => {
    const korean = answerRules("ko");
    expect(KOREAN_TERMS.length).toBeGreaterThan(0);
    for (const term of KOREAN_TERMS) {
      expect(korean).toContain(termLine(term));
    }
    expect(answerRules("en")).not.toContain("Korean terms decided by the project");
  });

  it("start from the decisions the owner named", () => {
    const decided = (use: string, never: string[]) =>
      KOREAN_TERMS.find(
        (t) =>
          t.use === use &&
          t.never.length === never.length &&
          never.every((w) => t.never.includes(w)),
      );
    expect(decided("가볍게 치다", ["때리다", "매"])?.context).toContain("4:34");
    expect(decided("때리다", [])?.context).toContain("slap");
    expect(decided("알라를 섬기고 경배하는 자", ["종"])).toBeDefined();
    expect(decided("예언자", ["선지자"])).toBeDefined();
    expect(decided("알라", ["하나님"])).toBeDefined();
    expect(decided("알신끼띠", ["앗샨끼띠", "알샨키티"])).toBeDefined();
    expect(decided("알샤피이", ["아샤피이", "앗샤피이"])?.arabic).toBe("الشافعي");
    expect(termLine({ arabic: "ع", context: "c", use: "u", never: ["x", "y"], reason: "r." })).toBe(
      "- ع (c): write u; never x, y. r.",
    );
  });

  it("tell Korean answers that a name with al- never takes a sound change at the start", () => {
    const article = KOREAN_TERMS.find((t) => t.arabic === "ال in a name");
    expect(article?.use).toContain("알 + the name, always, with no sound change at the start");
    expect(article?.never).toEqual(expect.arrayContaining(["앗-", "안-", "아르-"]));
    expect(answerRules("ko")).toContain(
      "never a sound change such as 앗, 안, 아르 or a bare 아 in place of 알",
    );
  });

  it("add the explanation rules only when there is an approved explanation", () => {
    expect(answerRules("en")).not.toContain("must not contradict the approved explanation");
    expect(answerRules("en", true)).toContain(
      "13. The answer must not contradict the approved explanation.",
    );
    expect(answerRules("en", true)).toContain(
      "Leaving out its note that a report is weak or lacks a full chain counts as contradicting it.",
    );
    expect(answerRules("en", true)).toContain("14. Do not cite the approved explanation itself.");
    expect(answerRules("en", true)).toContain("Every statement still needs the labels");
  });
});

describe("buildAnswerMessages", () => {
  it("gives the verses' Tanzil text, the question and the labelled passages", () => {
    const [system, user] = buildAnswerMessages(question, [passage("a"), passage("b")]);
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

  it("leaves out the explanation block and its rules when the section has none", () => {
    const [system, user] = buildAnswerMessages(question, [passage("a")]);
    expect(system.content).toBe(answerRules("en", false));
    expect(system.content).not.toContain("13.");
    expect(user.content).not.toContain("Approved explanation");
    expect(user.content).toContain(`Reader's question: ${question.text}\n\nPassages:`);
  });

  it("puts the approved explanation after the question and before the passages", () => {
    const [system, user] = buildAnswerMessages({ ...question, explanation: approved }, [
      passage("a"),
    ]);
    expect(system.content).toBe(answerRules("en", true));
    const text = user.content;
    const block = text.indexOf("Approved explanation of these verses");
    expect(block).toBeGreaterThan(text.indexOf("Reader's question:"));
    expect(block).toBeLessThan(text.indexOf("Passages:"));
    expect(text).toContain(
      "- [Placeholder meaning.]\n- Related verse 4:69: [Placeholder related verse.]\n\nPassages:",
    );
    expect(text).not.toContain("In English:");
  });

  it("follows each Korean point with its English", () => {
    const korean: ReaderQuestion = {
      ...question,
      text: "질문",
      language: "ko",
      explanation: [{ text: "[자리표시 의미]", english: "[Placeholder meaning.]", verse: null }],
    };
    const [, user] = buildAnswerMessages({ ...korean, searchQuery: "The question" }, [
      passage("a"),
    ]);
    expect(user.content).toContain("- [자리표시 의미]\n  In English: [Placeholder meaning.]");
  });

  it("adds the English used for the search when the question was translated", () => {
    const korean = { ...question, text: "질문", language: "ko" as const };
    const [, user] = buildAnswerMessages({ ...korean, searchQuery: "The question" }, [
      passage("a"),
    ]);
    expect(user.content).toContain("Reader's question: 질문\nIn English: The question");
  });

  it("labels the passages the approved explanation cites first, then the search's", () => {
    const [system, user] = buildAnswerMessages(
      {
        ...question,
        explanation: approved,
        approvedPassages: [approvedPassage("q1", "[Placeholder passage text.]")],
      },
      [passage("a"), passage("b")],
    );
    expect(user.content).toContain(
      "[P1] الجامع لأحكام القرآن, al-Qurṭubī, volume 5, pages 168–170 (cited by the approved explanation)\n[Placeholder passage text.]",
    );
    expect(user.content).toContain("[P2] زاد المسير في علم التفسير");
    expect(user.content).toContain("[P3] زاد المسير في علم التفسير");
    expect(user.content).not.toContain("[P4]");
    expect(user.content.indexOf("[P1]")).toBeGreaterThan(user.content.indexOf("Passages:"));
    expect(system.content).toContain('The passages marked "cited by the approved explanation"');
  });

  it("cuts long passages", () => {
    const long = "ب".repeat(PASSAGE_CHARS + 500);
    const [, user] = buildAnswerMessages(question, [passage("a", long)]);
    expect(user.content).toContain(`${"ب".repeat(PASSAGE_CHARS)}…`);
    expect(user.content).not.toContain("ب".repeat(PASSAGE_CHARS + 1));
  });
});

describe("conversations and other verses (ADR 0033)", () => {
  it("limits each paragraph's citations and asks for other verses by number", () => {
    const rules = answerRules("en");
    expect(rules).toContain("only the passages that paragraph actually uses, at most 4:");
    expect(rules).toContain(
      "11. When the passages or the approved explanation show that other verses",
    );
    expect(rules).toContain("like (2:255) or (2:255-257)");
    expect(rules).toContain("12. The earlier messages of the conversation are background");
  });

  it("puts the earlier turns between the rules and the question", () => {
    const history = [
      { role: "user" as const, content: "[Placeholder earlier question]" },
      { role: "assistant" as const, content: "[Placeholder earlier answer]" },
    ];
    const messages = buildAnswerMessages({ ...question, history }, [passage("a")]);
    expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(messages[1].content).toBe("[Placeholder earlier question]");
    expect(messages[3].content).toContain(`Reader's question: ${question.text}`);
  });

  it("names every span, or none for a general question", () => {
    const [, two] = buildAnswerMessages(
      { ...question, spans: [...question.spans, { surah: 2, from: 255, to: 255 }] },
      [passage("a")],
    );
    expect(two.content).toContain("Verses: Quran 1:6-7, 2:255 (Tanzil text)");
    const [, general] = buildAnswerMessages({ ...question, spans: [], verses: [] }, [passage("a")]);
    expect(general.content).toContain("Verses: none (a question about the Quran in general)");
  });
});

describe("ANSWER_SCHEMA", () => {
  it("asks for answerable and paragraphs with their passages", () => {
    expect(ANSWER_SCHEMA.required).toEqual(["answerable", "paragraphs"]);
    expect(ANSWER_SCHEMA.properties.paragraphs.items.required).toEqual(["text", "passages"]);
  });
});
