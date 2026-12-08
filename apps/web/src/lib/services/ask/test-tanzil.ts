import { tanzilVerses } from "@/lib/ai/fixtures/recorded";
import type { TanzilLookup } from "./quran-quote";

// Test helpers: every Quran word in these tests comes from the Tanzil text in content/. None is
// typed by hand (CLAUDE.md, Content rules).

/** The Tanzil text of a surah, keyed "surah:ayah". */
export function tanzilLookup(...surahs: number[]): Map<string, string> {
  return new Map(
    surahs.flatMap((s) => tanzilVerses(s).map((v) => [`${v.surah}:${v.ayah}`, v.textAr] as const)),
  );
}

/** A verse's Tanzil words. */
export function tanzilWords(tanzil: TanzilLookup, key: string): string[] {
  return (tanzil.get(key) ?? "").split(/\s+/).filter(Boolean);
}

/**
 * Tanzil words as a model tends to write them: without vowel marks and Quranic signs, and with a
 * plain alef for alef wasla. This is the spelling a quote has to survive.
 */
export function plainSpelling(words: readonly string[]): string {
  return words
    .map((w) => w.replace(/[ً-ٰٟۖ-ۭ]/g, "").replace(/ٱ/g, "ا"))
    .filter(Boolean)
    .join(" ");
}
