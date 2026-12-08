import { describe, expect, it } from "vitest";
import { MAX_NAMED, checkedVerses, findVerseRefs, type SurahNames } from "./verse-refs";

const surahs: SurahNames[] = [
  { number: 1, names: ["الفاتحة", "Al-Fatiha", "알파티하"] },
  { number: 2, names: ["البقرة", "Al-Baqara", "알바까라"] },
  { number: 3, names: ["آل عمران", "Aal-i-Imraan", "알이므란"] },
];

const find = (question: string) => findVerseRefs(question, surahs);
const verse = (surah: number, from: number, to = from) => ({ surah, from, to });

describe("findVerseRefs", () => {
  it("finds surah:verse numbers and ranges", () => {
    expect(find("What does 2:255 say?")).toEqual([verse(2, 255)]);
    expect(find("Explain 2:255-257 and 3 : 18")).toEqual([verse(2, 255, 257), verse(3, 18)]);
    expect(find("2:1–5")).toEqual([verse(2, 1, 5)]);
  });

  it("finds Korean chapter and verse numbers", () => {
    expect(find("2장 255절은 무슨 뜻인가요?")).toEqual([verse(2, 255)]);
    expect(find("2장 1-5절")).toEqual([verse(2, 1, 5)]);
  });

  it("finds 'surah N verse M'", () => {
    expect(find("What is in surah 2 verse 255?")).toEqual([verse(2, 255)]);
    expect(find("Sura 3, ayah 18-19")).toEqual([verse(3, 18, 19)]);
  });

  it("finds a surah's name followed by a verse, in any of its names and spellings", () => {
    expect(find("What does al-Baqara 5 mean?")).toEqual([verse(2, 5)]);
    expect(find("al-Baqarah verse 5")).toEqual([verse(2, 5)]);
    expect(find("Baqara 5-7")).toEqual([verse(2, 5, 7)]);
    expect(find("Al Fatiha: 7")).toEqual([verse(1, 7)]);
    expect(find("Aal i Imran 18")).toEqual([verse(3, 18)]);
    expect(find("البقرة 255")).toEqual([verse(2, 255)]);
    expect(find("알바까라의 5절")).toEqual([verse(2, 5)]);
  });

  it("ignores a name with no verse after it, and numbers that are not verses", () => {
    expect(find("Why is al-Baqara the longest surah?")).toEqual([]);
    expect(find("In 1990 I read 3 books")).toEqual([]);
  });

  it("keeps only verses that exist", () => {
    expect(find("2:300 and 1:8 and 115:1 and 1:0")).toEqual([]);
    expect(find("1:5-9")).toEqual([]);
  });

  it("keeps the order they are named in, without repeats, at most MAX_NAMED", () => {
    expect(find("al-Baqara 5, then 1:2, then 2:5")).toEqual([verse(2, 5), verse(1, 2)]);
    expect(find("1:1 1:2 1:3 1:4 1:5")).toHaveLength(MAX_NAMED);
  });
});

describe("checkedVerses", () => {
  it("keeps the model's verses that exist, without repeats", () => {
    expect(checkedVerses(["2:255", "2:255", "2:300", "x", " 1:1-7 "])).toEqual([
      verse(2, 255),
      verse(1, 1, 7),
    ]);
  });
});
