import { describe, expect, it } from "vitest";
import {
  findQuotes,
  hasUncheckedArabic,
  matchQuote,
  quotedVerseKeys,
  skeleton,
  type QuranQuote,
} from "./quran-quote";
import { plainSpelling, tanzilLookup, tanzilWords } from "./test-tanzil";

const tanzil = tanzilLookup(1, 2);
const verse6 = tanzilWords(tanzil, "1:6");
const verse7 = tanzilWords(tanzil, "1:7");

function quote(quoted: string, surah = 1, from = 6, to = from): QuranQuote {
  return { start: 0, end: 0, quoted, verses: { surah, from, to } };
}

describe("findQuotes", () => {
  it("finds ﴿…﴾ followed by its verse number, or a range", () => {
    const a = plainSpelling(verse6.slice(0, 2));
    const b = plainSpelling(verse7.slice(0, 2));
    const text = `Before ﴿${a}﴾ (1:6) middle ﴿${b}﴾ [1:6–7] after.`;
    const quotes = findQuotes(text);
    expect(quotes.map((q) => [q.quoted, q.verses])).toEqual([
      [a, { surah: 1, from: 6, to: 6 }],
      [b, { surah: 1, from: 6, to: 7 }],
    ]);
    expect(text.slice(quotes[0].start, quotes[0].end)).toBe(`﴿${a}﴾ (1:6)`);
  });

  it("lists the verses quoted, to load them", () => {
    const a = plainSpelling(verse6);
    expect(quotedVerseKeys([`﴿${a}﴾ (1:6-7)`, `﴿${a}﴾ (2:255)`])).toEqual(["1:6", "1:7", "2:255"]);
  });
});

describe("matchQuote", () => {
  it("accepts the verse in plain spelling and gives back Tanzil's words", () => {
    expect(matchQuote(quote(plainSpelling(verse6)), tanzil)).toEqual({
      textAr: verse6.join(" "),
      verses: { surah: 1, from: 6, to: 6 },
    });
  });

  it("accepts a run of whole words from the middle of a verse", () => {
    const run = verse7.slice(1, 4);
    expect(matchQuote(quote(plainSpelling(run), 1, 7), tanzil)?.textAr).toBe(run.join(" "));
  });

  it("accepts a long vowel written in, as plain spelling does", () => {
    const words = plainSpelling(verse6).split(" ");
    words[1] = `${words[1].slice(0, -1)}ا${words[1].slice(-1)}`;
    expect(matchQuote(quote(words.join(" ")), tanzil)?.textAr).toBe(verse6.join(" "));
  });

  it("accepts a quote over two verses", () => {
    const text = plainSpelling([...verse6, ...verse7.slice(0, 2)]);
    expect(matchQuote(quote(text, 1, 6, 7), tanzil)?.textAr).toBe(
      [...verse6, ...verse7.slice(0, 2)].join(" "),
    );
  });

  it("refuses a changed letter", () => {
    const text = plainSpelling(verse6);
    const changed = text.replace(/ق/, "ك");
    expect(changed).not.toBe(text);
    expect(matchQuote(quote(changed), tanzil)).toBeNull();
  });

  it("refuses part of a word", () => {
    const text = plainSpelling(verse6.slice(1));
    // Drop the quote's last letter, so it ends inside a word.
    expect(matchQuote(quote(text.slice(0, -1)), tanzil)).toBeNull();
  });

  it("refuses words from another verse than the one named", () => {
    expect(matchQuote(quote(plainSpelling(verse7.slice(0, 3)), 1, 6), tanzil)).toBeNull();
  });

  it("refuses a verse it doesn't have, or a backwards range", () => {
    expect(matchQuote(quote(plainSpelling(verse6), 1, 9), tanzil)).toBeNull();
    expect(matchQuote(quote(plainSpelling(verse6), 3, 6), tanzil)).toBeNull();
    expect(matchQuote(quote(plainSpelling(verse6), 1, 7, 6), tanzil)).toBeNull();
  });

  it("refuses an empty quote or one with an ellipsis", () => {
    expect(matchQuote(quote(""), tanzil)).toBeNull();
    expect(matchQuote(quote("…"), tanzil)).toBeNull();
    const gap = `${plainSpelling(verse7.slice(0, 1))} … ${plainSpelling(verse7.slice(3, 4))}`;
    expect(matchQuote(quote(gap, 1, 7), tanzil)).toBeNull();
  });
});

describe("hasUncheckedArabic", () => {
  const three = plainSpelling(verse6.slice(0, 3));

  it("passes text with checked quotes, a single Arabic word, or ﷺ", () => {
    expect(hasUncheckedArabic(`Text ﴿${three}﴾ (1:6) more.`)).toBe(false);
    expect(hasUncheckedArabic(`The word ${plainSpelling(verse6.slice(1, 2))} means…`)).toBe(false);
    expect(hasUncheckedArabic("The Prophet ﷺ said")).toBe(false);
  });

  it("flags three Arabic words outside quote marks, or a stray quote mark", () => {
    expect(hasUncheckedArabic(`Text ${three} more.`)).toBe(true);
    expect(hasUncheckedArabic(`Text ﴿${three}﴾ more.`)).toBe(true);
    expect(hasUncheckedArabic("Text ﴾ more.")).toBe(true);
  });
});

describe("skeleton", () => {
  it("is the same for Tanzil's spelling and the plain one", () => {
    for (const word of [...verse6, ...verse7]) {
      expect(skeleton(plainSpelling([word]))).toBe(skeleton(word));
    }
  });
});
