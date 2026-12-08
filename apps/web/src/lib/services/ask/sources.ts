import type { Passage, SourceType } from "@/lib/domain/content";
import type { ApprovedPassage, RetrievedPassage } from "@/lib/domain/qa";
import { westernDigits } from "@/lib/services/passages/arabic";
import { sourceNumbering, type SourceView } from "@/lib/services/reading/surah-view";
import { shamelaUrlOrNull } from "@/lib/services/shamela";
import type { AnswerSegment, CheckedParagraph } from "./check";

/** A paragraph of a checked answer, ready to show: its text and quotes, then its source chips. */
export type AnswerParagraphView = { segments: AnswerSegment[]; sources: SourceView[] };

const SOURCE_TYPES: Record<string, SourceType> = {
  التفسير: "tafsir",
  "علوم القرآن وأصول التفسير": "tafsir",
  "كتب السنة": "hadith",
  "شروح الحديث": "hadith",
  "التخريج والأطراف": "hadith",
  "الغريب والمعاجم": "word_dictionary",
  "النحو والصرف": "word_dictionary",
};

/**
 * A search result as a passage the source chips can show (ADR 0021): the book, author, volume and
 * printed pages the search returned, and the Shamela link built from its ids. Nothing comes from
 * the model's text. The passage's own text stays on the server.
 */
export function passageFromSearch(result: RetrievedPassage): Passage {
  return {
    id: `athars:${result.id}`,
    source: {
      id: `shamela:${result.bookId ?? result.bookName}`,
      titleAr: result.bookName,
      titleEn: null,
      author: result.author,
      edition: null,
      type: SOURCE_TYPES[result.category] ?? "tafsir",
    },
    volume: volumeOf(result.partTitle),
    page: pagesOf(result.pages),
    verse: null,
    textAr: null,
    summary: { en: null, ko: null },
    url: shamelaUrlOrNull(result.bookId, result.startPageId),
  };
}

/**
 * The checked paragraphs with their chips, numbered by first appearance across the answer. The
 * passages run as the model's labels do: those the approved explanation cites, whose chips are
 * their source records as on the surah page, then the search's.
 */
export function answerParagraphs(
  paragraphs: readonly CheckedParagraph[],
  approved: readonly ApprovedPassage[],
  retrieved: readonly RetrievedPassage[],
): AnswerParagraphView[] {
  const passages = [...approved.map(({ passage }) => passage), ...retrieved.map(passageFromSearch)];
  const number = sourceNumbering(new Map(passages.map((p) => [p.id, p])));
  return paragraphs.map(({ segments, passageIndexes }) => ({
    segments,
    sources: number(passageIndexes.map((i) => ({ passageId: passages[i].id, quoting: null }))),
  }));
}

/** "٣" is volume 3. A one-volume book's part title is its own title: no volume then. */
function volumeOf(partTitle: string | null): string | null {
  const digits = partTitle ? westernDigits(partTitle.trim()) : "";
  return /^\d+$/.test(digits) ? digits : null;
}

/** "45–46", or "177" for one page. */
function pagesOf(pages: [number, number] | null): string | null {
  if (!pages) {
    return null;
  }
  const [first, last] = pages;
  return first === last ? String(first) : `${first}–${last}`;
}
