/**
 * Quran quotes in a generated answer (ADR 0031). The model writes a quote as ﴿…﴾ (s:v) or
 * ﴿…﴾ (s:v-w). A quote is kept only when its words are a run of whole words of that verse in the
 * Tanzil text, and the reader then sees the Tanzil words, never the model's Arabic.
 *
 * The comparison is on the letters that carry the words' consonants. Uthmani and plain spellings
 * differ in vowel marks, Quranic signs, the forms of alef and hamza, and the long vowels written or
 * left out (ٱلصِّرَٰطَ, الصراط), so those are set aside on both sides before comparing.
 */

/** The Tanzil text of a verse, keyed "surah:ayah". */
export type TanzilLookup = ReadonlyMap<string, string>;

export type VerseRange = { surah: number; from: number; to: number };

export type QuranQuote = {
  /** Where the quote, with its verse number, sits in the paragraph. */
  start: number;
  end: number;
  /** The model's Arabic between ﴿ and ﴾. */
  quoted: string;
  verses: VerseRange;
};

export type MatchedQuote = { textAr: string; verses: VerseRange };

const QUOTE = /﴿([^﴿﴾]*)﴾\s*[([]\s*(\d{1,3})\s*:\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*[)\]]/g;

/** Arabic letters, without the marks: the test for "an Arabic word". */
const ARABIC_LETTER = /[ء-يٱ-ۓ]/;

/** The quotes in a paragraph, in order. */
export function findQuotes(text: string): QuranQuote[] {
  return [...text.matchAll(QUOTE)].map((m) => {
    const surah = Number(m[2]);
    const from = Number(m[3]);
    return {
      start: m.index,
      end: m.index + m[0].length,
      quoted: m[1],
      verses: { surah, from, to: m[4] ? Number(m[4]) : from },
    };
  });
}

/** The keys of every verse the paragraphs quote, to load their Tanzil text. */
export function quotedVerseKeys(texts: readonly string[]): string[] {
  const keys = new Set<string>();
  for (const text of texts) {
    for (const { verses } of findQuotes(text)) {
      for (let ayah = verses.from; ayah <= verses.to && ayah - verses.from < 50; ayah++) {
        keys.add(`${verses.surah}:${ayah}`);
      }
    }
  }
  return [...keys];
}

/**
 * What is left of a paragraph once its well-formed quotes are taken out is checked too: a stray
 * ﴿ or ﴾, or three Arabic words in a row, may be a Quran quote that skipped the check.
 */
export function hasUncheckedArabic(text: string): boolean {
  const rest = text.replace(QUOTE, " ");
  if (/[﴿﴾]/.test(rest)) {
    return true;
  }
  let run = 0;
  for (const token of rest.split(/\s+/)) {
    run = ARABIC_LETTER.test(token) ? run + 1 : 0;
    if (run >= 3) {
      return true;
    }
  }
  return false;
}

/**
 * The quote as Tanzil writes it, or null when it isn't a run of whole words of the verses it
 * names, or a verse isn't in `tanzil`.
 */
export function matchQuote(quote: QuranQuote, tanzil: TanzilLookup): MatchedQuote | null {
  const { surah, from, to } = quote.verses;
  if (to < from || to - from > 10) {
    return null;
  }
  const words: string[] = [];
  for (let ayah = from; ayah <= to; ayah++) {
    const text = tanzil.get(`${surah}:${ayah}`);
    if (text === undefined) {
      return null;
    }
    words.push(...text.split(/\s+/).filter(Boolean));
  }

  const wanted = quote.quoted.split(/\s+/).map(skeleton).join("");
  if (wanted.length < 2) {
    return null;
  }

  // The verse's letters run together, remembering where each word starts and ends.
  const letters = words.map(skeleton);
  const starts = new Map<number, number>();
  const ends = new Map<number, number>();
  let offset = 0;
  letters.forEach((word, i) => {
    if (word) {
      if (!starts.has(offset)) starts.set(offset, i);
      offset += word.length;
      ends.set(offset, i);
    }
  });
  const all = letters.join("");

  for (let at = all.indexOf(wanted); at !== -1; at = all.indexOf(wanted, at + 1)) {
    const first = starts.get(at);
    const last = ends.get(at + wanted.length);
    if (first !== undefined && last !== undefined && last >= first) {
      return { textAr: words.slice(first, last + 1).join(" "), verses: quote.verses };
    }
  }
  return null;
}

/**
 * A word's consonant skeleton: no vowel marks, Quranic signs or tatweel, and no alef, hamza or
 * long-vowel letters (written in one spelling and not the other). ة counts as ه.
 */
export function skeleton(word: string): string {
  return word
    .normalize("NFC")
    .replace(/ة/g, "ه")
    .replace(/[ٱأإآاىيیئؤوء]/g, "")
    .replace(/[^ء-ي]/g, "");
}
