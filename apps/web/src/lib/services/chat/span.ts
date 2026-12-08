import type { VerseSpan } from "@/lib/domain/qa";

/** "2:1-5" or "2:7" as a span of one surah, with no limit on its length; null when it isn't one. */
function readSpan(value: string): VerseSpan | null {
  const match = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(value);
  if (!match) {
    return null;
  }
  const from = Number(match[2]);
  const to = match[3] ? Number(match[3]) : from;
  return to >= from ? { surah: Number(match[1]), from, to } : null;
}

/**
 * The verses a section conversation covers once a question about `asked` is added: from the
 * first verse asked about to the last, "2:1-20". Null when they aren't of the same surah.
 */
export function widenSpan(covered: string, asked: string): string | null {
  const a = readSpan(covered);
  const b = readSpan(asked);
  if (!a || !b || a.surah !== b.surah) {
    return null;
  }
  const from = Math.min(a.from, b.from);
  const to = Math.max(a.to, b.to);
  return from === to ? `${a.surah}:${from}` : `${a.surah}:${from}-${to}`;
}
