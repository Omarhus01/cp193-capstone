import { describe, expect, it } from "vitest";
import type { CheckedParagraph } from "./check";
import { linkedVerses, verseHref, withVerseLinks } from "./verse-links";

const paragraphs: CheckedParagraph[] = [
  {
    segments: [
      { kind: "text", text: "Placeholder " },
      { kind: "quran", textAr: "ابت", ref: "1:6–7" },
      { kind: "verse", ref: "2:255", surah: 2, ayah: 255 },
      { kind: "verse", ref: "3:18", surah: 3, ayah: 18 },
    ],
    passageIndexes: [0],
  },
  { segments: [{ kind: "verse", ref: "2:255", surah: 2, ayah: 255 }], passageIndexes: [0] },
];

describe("verse links", () => {
  it("opens the verse on its surah page", () => {
    expect(verseHref({ surah: 2, ayah: 255 })).toBe("/surah/2#verse-2-255");
  });

  it("lists the first verse of every quote and named verse, once", () => {
    expect(linkedVerses(paragraphs)).toEqual([
      { surah: 1, ayah: 6 },
      { surah: 2, ayah: 255 },
      { surah: 3, ayah: 18 },
    ]);
  });

  it("links only the verses the site has", () => {
    const [first] = withVerseLinks(paragraphs, new Set(["1:6", "2:255"]));
    expect(first.segments).toEqual([
      { kind: "text", text: "Placeholder " },
      { kind: "quran", textAr: "ابت", ref: "1:6–7", href: "/surah/1#verse-1-6" },
      { kind: "verse", ref: "2:255", surah: 2, ayah: 255, href: "/surah/2#verse-2-255" },
      { kind: "verse", ref: "3:18", surah: 3, ayah: 18 },
    ]);
    expect(first.passageIndexes).toEqual([0]);
  });
});
