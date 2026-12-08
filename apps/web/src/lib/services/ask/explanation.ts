import type { ContentItem, Localized, SurahContent } from "@/lib/domain/content";
import type { AnswerLanguage, ApprovedPoint, VerseSpan } from "@/lib/domain/qa";

/**
 * The published explanation of the reading section a question is about, as approved background
 * for the model (ADR 0031): the points the page shows, in its order (Meaning, Background, Related
 * verses), in the page language, with the English on Korean pages. Empty when the span is not a
 * reading section with a published explanation. `getSurahContent` returns published explanations
 * only.
 */
export function approvedExplanation(
  content: SurahContent | null,
  span: VerseSpan,
  language: AnswerLanguage,
): ApprovedPoint[] {
  const explanation = content?.readingSections.find(
    ({ explanation }) =>
      explanation &&
      explanation.span.start.surah === span.surah &&
      explanation.span.start.ayah === span.from &&
      explanation.span.end.surah === span.surah &&
      explanation.span.end.ayah === span.to,
  )?.explanation;
  if (!explanation) {
    return [];
  }
  const { context, background, relatedVerses } = explanation.parts;
  const point = (text: Localized, verse: string | null): ApprovedPoint[] => {
    const own = text[language];
    if (!own) {
      return [];
    }
    const english = language === "ko" && text.en ? plain(text.en) : null;
    return [{ text: plain(own), english, verse }];
  };
  const items = (list: ContentItem[]) => list.flatMap(({ text }) => point(text, null));
  return [
    ...items(context),
    ...items(background),
    ...relatedVerses.flatMap(({ text, verse }) => point(text, `${verse.surah}:${verse.ayah}`)),
  ];
}

/** Content text without its bold and italic markers (RichText's **…** and *…*). */
function plain(text: string): string {
  return text.replace(/\*{1,2}([^*]+)\*{1,2}/g, "$1").trim();
}
