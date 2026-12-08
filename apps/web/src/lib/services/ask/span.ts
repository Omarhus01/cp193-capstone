import type { VerseRef } from "@/lib/domain/content";
import type { VerseSpan } from "@/lib/domain/qa";

const SURAH_COUNT = 114;
/** The longest span a question may be about: more than any reading section or mushaf page. */
const MAX_VERSES = 60;

/** "1:1-7" or "1:6" as a span, or null when it isn't one. */
export function parseSpan(value: string): VerseSpan | null {
  const match = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const surah = Number(match[1]);
  const from = Number(match[2]);
  const to = match[3] ? Number(match[3]) : from;
  const valid =
    surah >= 1 && surah <= SURAH_COUNT && from >= 1 && to >= from && to - from < MAX_VERSES;
  return valid ? { surah, from, to } : null;
}

/** "1:1-7", or "1:6" for one verse. */
export function spanKey({ surah, from, to }: VerseSpan): string {
  return from === to ? `${surah}:${from}` : `${surah}:${from}-${to}`;
}

export function spanVerses({ surah, from, to }: VerseSpan): VerseRef[] {
  return Array.from({ length: to - from + 1 }, (_, i) => ({ surah, ayah: from + i }));
}

/** The span of a block of the surah page, from its first verse to its last: "1:1-7". */
export function blockSpan(verses: readonly VerseRef[]): string {
  const first = verses[0];
  const last = verses[verses.length - 1];
  return first ? spanKey({ surah: first.surah, from: first.ayah, to: last.ayah }) : "";
}

/** A span as the page writes ranges: "1:1–7". */
export function spanLabel(span: string): string {
  return span.replace("-", "–");
}
