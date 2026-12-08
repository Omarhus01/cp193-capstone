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
