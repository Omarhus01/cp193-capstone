import type { VerseRef } from "@/lib/domain/content";
import { verseAnchor } from "@/lib/services/reading/surah-view";
import type { AnswerSegment, CheckedParagraph } from "./check";

// Links from an answer to the verses it quotes or names (ADR 0033), so the reader can go and read
// them. A verse links to its place on the surah page, and only when the site has its text:
// surahs can be partial (ADR 0022).

/** The surah page at the verse: "/surah/2#verse-2-255", without the locale (Link adds it). */
export function verseHref(verse: VerseRef): string {
  return `/surah/${verse.surah}#${verseAnchor(verse)}`;
}

/** The first verse of every quote and verse the paragraphs name, to check that the site has them. */
export function linkedVerses(paragraphs: readonly CheckedParagraph[]): VerseRef[] {
  const refs = paragraphs.flatMap(({ segments }) => segments.flatMap(firstVerse));
  const seen = new Set<string>();
  return refs.filter(({ surah, ayah }) => {
    const key = `${surah}:${ayah}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

/**
 * The paragraphs with a link on every quote and named verse whose first verse the site has
 * (`onSite` holds "surah:ayah" keys).
 */
export function withVerseLinks<P extends { segments: AnswerSegment[] }>(
  paragraphs: readonly P[],
  onSite: ReadonlySet<string>,
): P[] {
  return paragraphs.map((paragraph) => ({
    ...paragraph,
    segments: paragraph.segments.map((segment) => {
      const [verse] = firstVerse(segment);
      return verse && onSite.has(`${verse.surah}:${verse.ayah}`)
        ? { ...segment, href: verseHref(verse) }
        : segment;
    }),
  }));
}

function firstVerse(segment: AnswerSegment): VerseRef[] {
  if (segment.kind === "verse") {
    return [{ surah: segment.surah, ayah: segment.ayah }];
  }
  if (segment.kind === "quran") {
    const match = /^(\d+):(\d+)/.exec(segment.ref);
    return match ? [{ surah: Number(match[1]), ayah: Number(match[2]) }] : [];
  }
  return [];
}
