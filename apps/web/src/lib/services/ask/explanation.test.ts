import { describe, expect, it } from "vitest";
import type { ContentItem, Explanation, Passage, SurahContent } from "@/lib/domain/content";
import { approvedExplanation, approvedPassages, citedPassageIds } from "./explanation";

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

/** A section whose points cite two passages: the first point both, the related verse only p2. */
function citingContent(): SurahContent {
  const cites = (...ids: string[]) => ids.map((passageId) => ({ passageId, quoting: null }));
  const section = explanation(6, 7);
  section.parts = {
    wordMeanings: [{ text: { en: "[word meaning]", ko: null }, citations: cites("p9") }],
    background: [],
    context: [
      { text: { en: "[first **point**]", ko: "[첫째]" }, citations: cites("p2", "p1") },
      { text: { en: "[second point]", ko: null }, citations: cites("p1") },
    ],
    relatedVerses: [
      {
        verse: { surah: 4, ayah: 69 },
        text: { en: "[why 4:69]", ko: null },
        citations: cites("p2"),
      },
    ],
  };
  return {
    ...content(),
    readingSections: [{ position: 1, span: span(6, 7), explanation: section }],
  };
}

function record(id: string, extra: Partial<Passage> = {}): Passage {
  return {
    id,
    source: {
      id: "book",
      titleAr: null,
      titleEn: "[Placeholder book]",
      author: "[Placeholder author]",
      edition: null,
      type: "tafsir",
    },
    volume: null,
    page: "1",
    verse: null,
    textAr: null,
    summary: { en: null, ko: null },
    url: null,
    ...extra,
  };
}

const sixToSeven = { surah: 1, from: 6, to: 7 };

describe("citedPassageIds", () => {
  it("lists the passages the section's points cite, in order of first citation, once each", () => {
    expect(citedPassageIds(citingContent(), sixToSeven)).toEqual(["p2", "p1"]);
    expect(citedPassageIds(citingContent(), { surah: 1, from: 6, to: 6 })).toEqual([]);
    expect(citedPassageIds(null, sixToSeven)).toEqual([]);
  });
});

describe("approvedPassages", () => {
  it("gives each passage its excerpt, its summary and the approved points that cite it", () => {
    const p1 = record("p1", { textAr: " [نص] ", summary: { en: "[*summary*]", ko: null } });
    const p2 = record("p2");
    expect(approvedPassages(citingContent(), sixToSeven, "en", [p1, p2])).toEqual([
      {
        passage: p2,
        text: [
          "Points of the approved explanation that cite this passage:",
          "- [first point]",
          "- Related verse 4:69: [why 4:69]",
        ].join("\n"),
      },
      {
        passage: p1,
        text: [
          "[نص]",
          "Summary: [summary]",
          "Points of the approved explanation that cite this passage:",
          "- [first point]",
          "- [second point]",
        ].join("\n"),
      },
    ]);
  });

  it("on Korean pages, gives the Korean points with their English, and the English summary when there is no Korean", () => {
    const p1 = record("p1", { summary: { en: "[summary]", ko: null } });
    expect(approvedPassages(citingContent(), sixToSeven, "ko", [p1])).toEqual([
      {
        passage: p1,
        text: [
          "Summary: [summary]",
          "Points of the approved explanation that cite this passage:",
          "- [첫째]",
          "  In English: [first point]",
        ].join("\n"),
      },
    ]);
  });

  it("leaves out a cited passage that isn't published, and is empty without an explanation", () => {
    expect(approvedPassages(citingContent(), sixToSeven, "en", [record("p2")])).toHaveLength(1);
    expect(approvedPassages(citingContent(), sixToSeven, "en", [])).toEqual([]);
    expect(approvedPassages(null, sixToSeven, "en", [record("p1")])).toEqual([]);
  });
});
