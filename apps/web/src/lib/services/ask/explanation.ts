import type {
  ContentItem,
  Explanation,
  Localized,
  Passage,
  SurahContent,
} from "@/lib/domain/content";
import type { AnswerLanguage, ApprovedPassage, ApprovedPoint, VerseSpan } from "@/lib/domain/qa";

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
  return sectionPoints(content, span).flatMap(({ text, verse }) => point(text, verse, language));
}

/** The ids of the passages the section's published explanation cites, in order of first citation. */
export function citedPassageIds(content: SurahContent | null, span: VerseSpan): string[] {
  const ids = sectionPoints(content, span).flatMap(({ citations }) =>
    citations.map(({ passageId }) => passageId),
  );
  return [...new Set(ids)];
}

/**
 * The passages the section's published explanation cites, for the model to read and cite (ADR
 * 0031), in order of first citation. Each one's text is its stored Arabic excerpt and summary, when
 * it has them, then the approved points that cite it: the project's reviewed reading of that
 * passage. `passages` are the published passages getPassages returned; a cited passage that isn't
 * among them is left out.
 */
export function approvedPassages(
  content: SurahContent | null,
  span: VerseSpan,
  language: AnswerLanguage,
  passages: readonly Passage[],
): ApprovedPassage[] {
  const byId = new Map(passages.map((p) => [p.id, p]));
  const points = sectionPoints(content, span);
  return citedPassageIds(content, span).flatMap((id) => {
    const passage = byId.get(id);
    if (!passage) {
      return [];
    }
    const citing = points
      .filter(({ citations }) => citations.some((c) => c.passageId === id))
      .flatMap(({ text, verse }) => point(text, verse, language))
      .map(pointLine);
    const summary = passage.summary[language] ?? passage.summary.en;
    const text = [
      passage.textAr?.trim() || null,
      summary ? `Summary: ${plain(summary)}` : null,
      citing.length > 0
        ? ["Points of the approved explanation that cite this passage:", ...citing].join("\n")
        : null,
    ].filter((part): part is string => part !== null);
    return [{ passage, text: text.join("\n") }];
  });
}

/** A point as the model reads it: "- text", with its verse and, on Korean pages, its English. */
export function pointLine({ text, english, verse }: ApprovedPoint): string {
  const line = verse ? `- Related verse ${verse}: ${text}` : `- ${text}`;
  return english ? `${line}\n  In English: ${english}` : line;
}

type SectionPoint = ContentItem & { verse: string | null };

/** The points of the section's published explanation, in the page's order, with their citations. */
function sectionPoints(content: SurahContent | null, span: VerseSpan): SectionPoint[] {
  const explanation = sectionExplanation(content, span);
  if (!explanation) {
    return [];
  }
  const { context, background, relatedVerses } = explanation.parts;
  return [
    ...context.map((item) => ({ ...item, verse: null })),
    ...background.map((item) => ({ ...item, verse: null })),
    ...relatedVerses.map(({ text, citations, verse }) => ({
      text,
      citations,
      verse: `${verse.surah}:${verse.ayah}`,
    })),
  ];
}

function sectionExplanation(content: SurahContent | null, span: VerseSpan): Explanation | null {
  return (
    content?.readingSections.find(
      ({ explanation }) =>
        explanation &&
        explanation.span.start.surah === span.surah &&
        explanation.span.start.ayah === span.from &&
        explanation.span.end.surah === span.surah &&
        explanation.span.end.ayah === span.to,
    )?.explanation ?? null
  );
}

/** A point in the page language, with the English on Korean pages; nothing when it has no text. */
function point(text: Localized, verse: string | null, language: AnswerLanguage): ApprovedPoint[] {
  const own = text[language];
  if (!own) {
    return [];
  }
  const english = language === "ko" && text.en ? plain(text.en) : null;
  return [{ text: plain(own), english, verse }];
}

/** Content text without its bold and italic markers (RichText's **…** and *…*). */
function plain(text: string): string {
  return text.replace(/\*{1,2}([^*]+)\*{1,2}/g, "$1").trim();
}

/**
 * The span of the reading section whose published explanation covers this verse, so a question
 * naming a verse gets that section's explanation and passages (ADR 0033). Null when no published
 * explanation covers it.
 */
export function explainedSpanOf(
  content: SurahContent | null,
  surah: number,
  ayah: number,
): VerseSpan | null {
  const explanation = content?.readingSections.find(
    ({ explanation }) =>
      explanation &&
      explanation.span.start.surah === surah &&
      explanation.span.end.surah === surah &&
      explanation.span.start.ayah <= ayah &&
      ayah <= explanation.span.end.ayah,
  )?.explanation;
  return explanation
    ? { surah, from: explanation.span.start.ayah, to: explanation.span.end.ayah }
    : null;
}
