import type { VerseSpan } from "@/lib/domain/qa";
import { versesExist } from "@/lib/services/quran/verse-counts";
import { normalizeForSearch } from "@/lib/services/surah-search";
import { parseSpan, spanKey } from "./span";

// Finding the verses a reader's question names (ADR 0033), so their published explanation and
// passages can be given to the model. This finds numbers ("2:255", "2장 255절", "surah 2 verse
// 255") and a surah's name followed by a verse ("al-Baqara 5"); the read step's model adds verses
// named otherwise ("Ayat al-Kursi"). Every verse is checked against Tanzil's verse counts.

/** The most verse references one question brings in, so a long list can't flood the prompt. */
export const MAX_NAMED = 3;

/** A surah and the names a reader may call it by: Arabic, English, Korean. */
export type SurahNames = { number: number; names: readonly string[] };

type Found = { at: number; span: VerseSpan };

const NUMBER = String.raw`(\d{1,3})`;
const DASH = String.raw`\s*[-–~]\s*`;

/** 2:255, 2:255-257 */
const COLON = new RegExp(
  String.raw`(?<![\d:])${NUMBER}\s*:\s*${NUMBER}(?:${DASH}${NUMBER})?(?![\d:])`,
  "g",
);
/** 2장 255절, 2장 255-257절 */
const KOREAN = new RegExp(
  String.raw`${NUMBER}\s*장\s*${NUMBER}(?:\s*절)?(?:${DASH}${NUMBER})?\s*절`,
  "g",
);
/** surah 2 verse 255, sura 2, ayah 255-257 */
const WORDS = new RegExp(
  String.raw`\bsurah?\s*${NUMBER}\s*,?\s*(?:verses?|ayahs?|ayat|aya)\s*${NUMBER}(?:${DASH}${NUMBER})?`,
  "gi",
);
/** After a surah's name: "5", ":5", "verse 5", "5절", "5-7" */
const AFTER_NAME = new RegExp(
  String.raw`^\s*(?:,|:)?\s*(?:verses?|ayahs?|ayat|aya)?\s*${NUMBER}(?:${DASH}${NUMBER})?(?:\s*절)?(?!\s*[:장\d])`,
  "i",
);
/** Korean particles a name may carry: "알바카라의 5절". */
const PARTICLE = /(?:의|에서|에)$/;

/**
 * The verses a question names, in the order it names them, without repeats, each checked against
 * the surah's verse count, at most MAX_NAMED.
 */
export function findVerseRefs(question: string, surahs: readonly SurahNames[]): VerseSpan[] {
  const found: Found[] = [];
  const add = (at: number, surah: string, from: string, to: string | undefined) => {
    const span = parseSpan(`${surah}:${from}${to ? `-${to}` : ""}`);
    if (span && versesExist(span.surah, span.from, span.to)) {
      found.push({ at, span });
    }
  };
  for (const pattern of [COLON, KOREAN, WORDS]) {
    for (const m of question.matchAll(pattern)) {
      add(m.index, m[1], m[2], m[3]);
    }
  }
  for (const { at, surah, rest } of namedSurahs(question, surahs)) {
    const m = AFTER_NAME.exec(rest);
    if (m) {
      add(at, String(surah), m[1], m[2]);
    }
  }
  return uniqueSpans(found.sort((a, b) => a.at - b.at).map((f) => f.span)).slice(0, MAX_NAMED);
}

/**
 * The verses the read step's model says the question names ("2:255", "2:1-5"), kept only when
 * they exist.
 */
export function checkedVerses(references: readonly string[]): VerseSpan[] {
  const spans = references.flatMap((reference) => {
    const span = parseSpan(reference);
    return span && versesExist(span.surah, span.from, span.to) ? [span] : [];
  });
  return uniqueSpans(spans);
}

/** The spans without repeats, in their order. */
export function uniqueSpans(spans: readonly VerseSpan[]): VerseSpan[] {
  const seen = new Set<string>();
  return spans.filter((span) => {
    const key = spanKey(span);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

/** Where the question names a surah: the surah, and the text after the name. */
function namedSurahs(
  question: string,
  surahs: readonly SurahNames[],
): { at: number; surah: number; rest: string }[] {
  const byName = new Map<string, number>();
  for (const { number, names } of surahs) {
    for (const name of names) {
      for (const key of nameKeys(name)) {
        byName.set(key, number);
      }
    }
  }
  const words = [...question.matchAll(/[^\s,.;:!?()[\]"“”]+/g)];
  const results: { at: number; surah: number; rest: string }[] = [];
  for (let i = 0; i < words.length; i++) {
    // The longest run of up to four words that is a surah's name ("Aal i Imran", "알 바카라").
    for (let length = Math.min(4, words.length - i); length >= 1; length--) {
      const last = words[i + length - 1];
      const end = last.index + last[0].length;
      const text = question.slice(words[i].index, end).replace(PARTICLE, "");
      const surah = byName.get(normalizeName(text));
      if (surah !== undefined) {
        results.push({ at: words[i].index, surah, rest: question.slice(end) });
        i += length - 1;
        break;
      }
    }
  }
  return results;
}

/** A name as compared, with and without its article: "Al-Baqarah" → "albaqara", "baqara". */
function nameKeys(name: string): string[] {
  const keys = [normalizeName(name)];
  const bare = name.replace(/^(?:a[lnrstdzh]{1,2}|알|아|앗|안|아르)[-\s‐]+/i, "");
  if (bare !== name) {
    keys.push(normalizeName(bare));
  }
  return keys.filter((key) => key.length >= 3);
}

/** As the surah search compares names, without a final h ("Baqarah" and "Baqara" are one). */
function normalizeName(text: string): string {
  return normalizeForSearch(text).replace(/h$/, "");
}
