import { describe, expect, it } from "vitest";
import type { ContentItem, Explanation, SurahContent } from "@/lib/domain/content";
import { approvedExplanation } from "./explanation";

// Placeholder text only, not explanations.

const span = (from: number, to: number) => ({
  start: { surah: 1, ayah: from, word: null },
  end: { surah: 1, ayah: to, word: null },
});

const point = (en: string | null, ko: string | null): ContentItem => ({
  text: { en, ko },
  citations: [{ passageId: "p1", quoting: null }],
});

function explanation(from: number, to: number): Explanation {
  return {
    id: `e${from}`,
    kind: "reading_section",
    span: span(from, to),
    parts: {
      wordMeanings: [point("[word meaning]", "[단어 뜻]")],
      background: [point("[background]", "[배경]")],
      context: [
        point("[meaning **bold** and *italic*]", "[의미 **굵게**]"),
        point("[en only]", null),
      ],
      relatedVerses: [{ verse: { surah: 4, ayah: 69 }, ...point("[why 4:69]", "[4:69 이유]") }],
    },
    contextLinks: [],
    passageIds: ["p1"],
  };
}

function content(): SurahContent {
  return {
    surah: {
      number: 1,
      nameAr: "اختبار",
      nameEn: "[Test]",
      nameKo: "[테스트]",
      revelationPlace: "meccan",
      verseCount: 7,
      basmalaAr: null,
    },
    brief: null,
    verses: [],
    wordMeanings: [],
    readingSections: [
      { position: 1, span: span(1, 5), explanation: explanation(1, 5) },
      { position: 2, span: span(6, 7), explanation: explanation(6, 7) },
      { position: 3, span: span(8, 9), explanation: null },
    ],
  };
}

describe("approvedExplanation", () => {
  it("gives the matching section's points in page order, without word meanings or markup", () => {
    expect(approvedExplanation(content(), { surah: 1, from: 6, to: 7 }, "en")).toEqual([
      { text: "[meaning bold and italic]", english: null, verse: null },
      { text: "[en only]", english: null, verse: null },
      { text: "[background]", english: null, verse: null },
      { text: "[why 4:69]", english: null, verse: "4:69" },
    ]);
  });

  it("gives the Korean with the English after it, skipping points not written in Korean", () => {
    expect(approvedExplanation(content(), { surah: 1, from: 6, to: 7 }, "ko")).toEqual([
      { text: "[의미 굵게]", english: "[meaning bold and italic]", verse: null },
      { text: "[배경]", english: "[background]", verse: null },
      { text: "[4:69 이유]", english: "[why 4:69]", verse: "4:69" },
    ]);
  });

  it("is empty without content, without a published explanation, or for a span that isn't a section", () => {
    expect(approvedExplanation(null, { surah: 1, from: 6, to: 7 }, "en")).toEqual([]);
    expect(approvedExplanation(content(), { surah: 1, from: 8, to: 9 }, "en")).toEqual([]);
    expect(approvedExplanation(content(), { surah: 1, from: 6, to: 6 }, "en")).toEqual([]);
    expect(approvedExplanation(content(), { surah: 2, from: 6, to: 7 }, "en")).toEqual([]);
  });
});
