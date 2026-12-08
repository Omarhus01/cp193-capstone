import { describe, expect, it } from "vitest";
import type { DraftParagraph } from "@/lib/domain/qa";
import { checkDraft } from "./check";
import { plainSpelling, tanzilLookup, tanzilWords } from "./test-tanzil";

const tanzil = tanzilLookup(1);
const verse6 = tanzilWords(tanzil, "1:6");

function check(paragraphs: DraftParagraph[], passageCount = 3) {
  return checkDraft({ paragraphs, passageCount }, tanzil);
}

describe("checkDraft", () => {
  it("passes a cited answer and keeps the passages it cites, once each", () => {
    expect(
      check([
        { text: "Placeholder paragraph one.", cites: ["P1", "P3", "P1"] },
        { text: "Placeholder paragraph two.", cites: ["P2"] },
      ]),
    ).toEqual({
      ok: true,
      paragraphs: [
        {
          segments: [{ kind: "text", text: "Placeholder paragraph one." }],
          passageIndexes: [0, 2],
        },
        { segments: [{ kind: "text", text: "Placeholder paragraph two." }], passageIndexes: [1] },
      ],
    });
  });

  it("shows a quote in Tanzil's words, apart from the text around it", () => {
    const result = check([
      { text: `Placeholder before ﴿${plainSpelling(verse6)}﴾ (1:6) after.`, cites: ["P1"] },
    ]);
    expect(result).toEqual({
      ok: true,
      paragraphs: [
        {
          segments: [
            { kind: "text", text: "Placeholder before " },
            { kind: "quran", textAr: verse6.join(" "), ref: "1:6" },
            { kind: "text", text: " after." },
          ],
          passageIndexes: [0],
        },
      ],
    });
  });

  it("declines an answer with no paragraphs, or a paragraph that cites nothing", () => {
    expect(check([])).toEqual({ ok: false, reason: "uncited" });
    expect(
      check([
        { text: "Placeholder cited.", cites: ["P1"] },
        { text: "Placeholder uncited.", cites: [] },
      ]),
    ).toEqual({ ok: false, reason: "uncited" });
  });

  it("declines a citation that isn't one of the retrieved passages", () => {
    for (const label of ["P4", "P0", "4", "Ibn Kathir"]) {
      expect(check([{ text: "Placeholder.", cites: ["P1", label] }])).toEqual({
        ok: false,
        reason: "unknownCitation",
      });
    }
  });

  it("declines banned terms (ADR 0008)", () => {
    expect(check([{ text: "Placeholder about God.", cites: ["P1"] }])).toEqual({
      ok: false,
      reason: "bannedTerm",
    });
    expect(check([{ text: "자리표시 하나님", cites: ["P1"] }])).toEqual({
      ok: false,
      reason: "bannedTerm",
    });
    expect(check([{ text: "Placeholder: there is no god but Allah.", cites: ["P1"] }]).ok).toBe(
      true,
    );
  });

  it("shows unmarked words of a verse in Tanzil's words, and leaves a single Arabic word", () => {
    const two = verse6.slice(1, 3);
    const one = plainSpelling(verse6.slice(1, 2));
    expect(
      check([{ text: `Placeholder (${plainSpelling(two)}), the word ${one}.`, cites: ["P1"] }]),
    ).toEqual({
      ok: true,
      paragraphs: [
        {
          segments: [
            { kind: "text", text: "Placeholder (" },
            { kind: "quran", textAr: two.join(" "), ref: "1:6" },
            { kind: "text", text: `), the word ${one}.` },
          ],
          passageIndexes: [0],
        },
      ],
    });
  });

  it("declines a quote that doesn't match Tanzil, or unmarked Arabic that matches no verse", () => {
    const changed = plainSpelling(verse6).replace(/ق/, "ك");
    expect(check([{ text: `Placeholder ﴿${changed}﴾ (1:6).`, cites: ["P1"] }])).toEqual({
      ok: false,
      reason: "quranMismatch",
    });
    expect(check([{ text: `Placeholder ${changed} unmarked.`, cites: ["P1"] }])).toEqual({
      ok: false,
      reason: "quranMismatch",
    });
    expect(
      check([{ text: `Placeholder ﴿${plainSpelling(verse6)}﴾ (2:6).`, cites: ["P1"] }]),
    ).toEqual({ ok: false, reason: "quranMismatch" });
  });
});

describe("checkDraft: citations and other verses (ADR 0033)", () => {
  it("passes a paragraph citing four passages and declines one citing five", () => {
    expect(check([{ text: "Placeholder.", cites: ["P1", "P2", "P3", "P4"] }], 5).ok).toBe(true);
    // A label repeated counts once.
    expect(check([{ text: "Placeholder.", cites: ["P1", "P2", "P3", "P4", "P1"] }], 5).ok).toBe(
      true,
    );
    expect(check([{ text: "Placeholder.", cites: ["P1", "P2", "P3", "P4", "P5"] }], 5)).toEqual({
      ok: false,
      reason: "tooManyCitations",
    });
  });

  it("shows another verse the answer names as a verse segment", () => {
    const result = check([{ text: "Placeholder, see (2:255) and [1:2-3].", cites: ["P1"] }]);
    expect(result.ok && result.paragraphs[0].segments).toEqual([
      { kind: "text", text: "Placeholder, see " },
      { kind: "verse", ref: "2:255", surah: 2, ayah: 255 },
      { kind: "text", text: " and " },
      { kind: "verse", ref: "1:2–3", surah: 1, ayah: 2 },
      { kind: "text", text: "." },
    ]);
  });

  it("doesn't take a quote's own verse number for another verse", () => {
    const result = check([
      { text: `Placeholder ﴿${plainSpelling(verse6)}﴾ (1:6).`, cites: ["P1"] },
    ]);
    expect(result.ok && result.paragraphs[0].segments.map((s) => s.kind)).toEqual([
      "text",
      "quran",
      "text",
    ]);
  });

  it("declines an answer naming a verse that doesn't exist", () => {
    for (const ref of ["(2:287)", "(1:0)", "(115:1)", "(1:5-9)"]) {
      expect(check([{ text: `Placeholder ${ref}.`, cites: ["P1"] }])).toEqual({
        ok: false,
        reason: "badVerseRef",
      });
    }
  });
});
