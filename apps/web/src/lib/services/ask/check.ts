import type { DraftParagraph } from "@/lib/domain/qa";
import { findBannedTerms } from "@/lib/services/terminology";
import {
  findArabicRuns,
  findQuotes,
  hasStrayQuoteMark,
  matchQuote,
  matchUnmarked,
  type MatchedQuote,
  type TanzilLookup,
} from "./quran-quote";

/** Why a draft was declined. Logged privately; the reader sees one polite message. */
export type CheckFailure = "uncited" | "unknownCitation" | "bannedTerm" | "quranMismatch";

/** A piece of an answer paragraph: the model's text, or a Quran quote in Tanzil's words. */
export type AnswerSegment =
  { kind: "text"; text: string } | { kind: "quran"; textAr: string; ref: string };

/** A paragraph that passed, with the indexes (into the retrieved passages) it cites. */
export type CheckedParagraph = { segments: AnswerSegment[]; passageIndexes: number[] };

export type CheckResult =
  { ok: true; paragraphs: CheckedParagraph[] } | { ok: false; reason: CheckFailure };

/**
 * The check before anything reaches the reader (ADR 0031). A draft is declined when:
 * - it has no paragraph, or a paragraph cites no passage (every claim needs a source);
 * - a paragraph cites a label that isn't one of the retrieved passages;
 * - findBannedTerms finds a banned term (ADR 0008);
 * - a Quran quote doesn't match the Tanzil text of the verse it names, a quote mark is left
 *   unpaired, or two or more Arabic words outside quote marks match no verse the answer is about
 *   (they may be a quote the model didn't mark).
 */
export function checkDraft(
  draft: { paragraphs: readonly DraftParagraph[]; passageCount: number },
  tanzil: TanzilLookup,
): CheckResult {
  const { paragraphs, passageCount } = draft;
  if (paragraphs.length === 0 || paragraphs.some((p) => p.cites.length === 0)) {
    return { ok: false, reason: "uncited" };
  }
  const indexes = paragraphs.map((p) => p.cites.map((label) => passageIndex(label, passageCount)));
  if (indexes.some((list) => list.some((i) => i === null))) {
    return { ok: false, reason: "unknownCitation" };
  }
  if (paragraphs.some((p) => findBannedTerms(p.text).length > 0)) {
    return { ok: false, reason: "bannedTerm" };
  }

  const checked: CheckedParagraph[] = [];
  for (const [n, paragraph] of paragraphs.entries()) {
    const segments = withTanzilQuotes(paragraph.text, tanzil);
    if (!segments) {
      return { ok: false, reason: "quranMismatch" };
    }
    checked.push({ segments, passageIndexes: [...new Set(indexes[n] as number[])] });
  }
  return { ok: true, paragraphs: checked };
}

/** P3 → 2, or null when there is no third passage. */
function passageIndex(label: string, passageCount: number): number | null {
  const match = /^P(\d+)$/.exec(label);
  const index = match ? Number(match[1]) - 1 : -1;
  return index >= 0 && index < passageCount ? index : null;
}

/** The paragraph's segments with every quote in Tanzil's words, or null if one doesn't match. */
function withTanzilQuotes(text: string, tanzil: TanzilLookup): AnswerSegment[] | null {
  if (hasStrayQuoteMark(text)) {
    return null;
  }
  const segments: AnswerSegment[] = [];
  let at = 0;
  for (const quote of findQuotes(text)) {
    const match = matchQuote(quote, tanzil);
    if (!match || !pushText(segments, text.slice(at, quote.start), tanzil)) {
      return null;
    }
    segments.push(quranSegment(match));
    at = quote.end;
  }
  return pushText(segments, text.slice(at), tanzil) ? segments : null;
}

/**
 * Adds a piece of the model's text. Unmarked Arabic of two or more words is shown in Tanzil's
 * words when it matches one of the verses; when it matches none, the piece is refused (false).
 */
function pushText(segments: AnswerSegment[], text: string, tanzil: TanzilLookup): boolean {
  let at = 0;
  for (const run of findArabicRuns(text)) {
    const match = matchUnmarked(run.text, tanzil);
    if (!match) {
      return false;
    }
    pushPlain(segments, text.slice(at, run.start));
    segments.push(quranSegment(match));
    at = run.end;
  }
  pushPlain(segments, text.slice(at));
  return true;
}

function pushPlain(segments: AnswerSegment[], text: string) {
  if (text.trim() !== "") {
    segments.push({ kind: "text", text });
  }
}

function quranSegment({ textAr, verses: { surah, from, to } }: MatchedQuote): AnswerSegment {
  return {
    kind: "quran",
    textAr,
    ref: from === to ? `${surah}:${from}` : `${surah}:${from}–${to}`,
  };
}
