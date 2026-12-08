import { describe, expect, it } from "vitest";
import type { Passage } from "@/lib/domain/content";
import type { RetrievedPassage } from "@/lib/domain/qa";
import { passageLabel } from "@/lib/services/reading/surah-view";
import { shamelaUrlOrNull } from "@/lib/services/shamela";
import { answerParagraphs, passageFromSearch } from "./sources";

const result: RetrievedPassage = {
  id: "122170000817",
  bookId: 12217,
  bookName: "تفسير البغوي - إحياء التراث",
  author: "البغوي، أبو محمد",
  category: "التفسير",
  partTitle: "٣",
  startPageId: 1277,
  pages: [45, 46],
  textAr: "[Book text removed.]",
};

describe("passageFromSearch", () => {
  it("cites the book, author, volume and printed pages the search returned", () => {
    const passage = passageFromSearch(result);
    expect(passage).toEqual({
      id: "athars:122170000817",
      source: {
        id: "shamela:12217",
        titleAr: "تفسير البغوي - إحياء التراث",
        titleEn: null,
        author: "البغوي، أبو محمد",
        edition: null,
        type: "tafsir",
      },
      volume: "3",
      page: "45–46",
      verse: null,
      textAr: null,
      summary: { en: null, ko: null },
      url: "https://shamela.ws/book/12217/1277",
    });
    expect(passageLabel(passage)).toEqual({
      key: "volumePages",
      values: {
        author: "البغوي، أبو محمد",
        title: "تفسير البغوي - إحياء التراث",
        volume: "3",
        page: "45–46",
      },
      edition: null,
    });
  });

  it("gives one page, and no volume for a one-volume book", () => {
    const passage = passageFromSearch({
      ...result,
      partTitle: "تفسير السعدي = تيسير الكريم الرحمن",
      pages: [177, 177],
    });
    expect(passage.volume).toBeNull();
    expect(passage.page).toBe("177");
    expect(passageLabel(passage).key).toBe("page");
  });

  it("links only when both Shamela ids are positive whole numbers", () => {
    expect(passageFromSearch({ ...result, startPageId: null }).url).toBeNull();
    expect(passageFromSearch({ ...result, bookId: null }).url).toBeNull();
    expect(shamelaUrlOrNull(0, 5)).toBeNull();
    expect(shamelaUrlOrNull(1.5, 5)).toBeNull();
    expect(shamelaUrlOrNull(-3, 5)).toBeNull();
  });

  it("types hadith and dictionary books", () => {
    expect(passageFromSearch({ ...result, category: "كتب السنة" }).source.type).toBe("hadith");
    expect(passageFromSearch({ ...result, category: "الغريب والمعاجم" }).source.type).toBe(
      "word_dictionary",
    );
  });
});

describe("answerParagraphs", () => {
  it("shows an approved passage as its own source record, as the surah page does", () => {
    const record: Passage = {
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
    const text = [{ kind: "text" as const, text: "one" }];
    const view = answerParagraphs(
      // The model's labels: P1 is the approved passage, P2 the search's.
      [{ segments: text, passageIndexes: [1, 0] }],
      [{ passage: record, text: "[Placeholder passage text.]" }],
      [result],
    );
    expect(view[0].sources).toEqual([
      { number: 1, passage: passageFromSearch(result), quoting: null },
      { number: 2, passage: record, quoting: null },
    ]);
  });

  it("numbers the chips by first appearance across the answer", () => {
    const passages = ["a", "b", "c"].map((id) => ({ ...result, id }));
    const text = (t: string) => [{ kind: "text" as const, text: t }];
    const view = answerParagraphs(
      [
        { segments: text("one"), passageIndexes: [2, 0] },
        { segments: text("two"), passageIndexes: [0, 1] },
      ],
      [],
      passages,
    );
    expect(view.map((p) => p.sources.map((s) => [s.number, s.passage.id]))).toEqual([
      [
        [1, "athars:c"],
        [2, "athars:a"],
      ],
      [
        [2, "athars:a"],
        [3, "athars:b"],
      ],
    ]);
    expect(view[0].segments).toEqual(text("one"));
  });
});
