import { describe, expect, it } from "vitest";
import { currentSectionAt, scrolledAway, type SectionTop } from "./current-section";

// Three sections in an 800-pixel window; the line is a quarter down, at 200.
const sections = (...tops: number[]): SectionTop[] =>
  tops.map((top, i) => ({ position: i + 1, top }));

describe("currentSectionAt", () => {
  it("is the last section whose top has passed the line a quarter down the window", () => {
    const state = { windowHeight: 800, atBottom: false, choice: null };
    expect(currentSectionAt({ ...state, sections: sections(0, 500, 1200) })).toBe(1);
    expect(currentSectionAt({ ...state, sections: sections(-600, 150, 900) })).toBe(2);
    expect(currentSectionAt({ ...state, sections: sections(-900, -300, 200) })).toBe(3);
  });

  it("is the first section before any has reached the line", () => {
    expect(
      currentSectionAt({
        sections: sections(300, 900),
        windowHeight: 800,
        atBottom: false,
        choice: null,
      }),
    ).toBe(1);
  });

  it("is the last section at the bottom of the page", () => {
    expect(
      currentSectionAt({
        sections: sections(-900, -100, 400),
        windowHeight: 800,
        atBottom: true,
        choice: null,
      }),
    ).toBe(3);
  });

  it("is a chosen section even at the bottom of the page", () => {
    // Jumping to section 2 of a short page lands at the bottom, with section 3 in view too.
    expect(
      currentSectionAt({
        sections: sections(-900, 0, 400),
        windowHeight: 800,
        atBottom: true,
        choice: { position: 2, landedAt: 950 },
      }),
    ).toBe(2);
  });

  it("ignores a chosen section that isn't on the page", () => {
    expect(
      currentSectionAt({
        sections: sections(0, 500),
        windowHeight: 800,
        atBottom: false,
        choice: { position: 7, landedAt: null },
      }),
    ).toBe(1);
  });

  it("has no section on a page without any", () => {
    expect(
      currentSectionAt({ sections: [], windowHeight: 800, atBottom: false, choice: null }),
    ).toBeUndefined();
  });
});

describe("scrolledAway", () => {
  it("is false before the jump has landed, and while the page stays where it landed", () => {
    expect(scrolledAway({ position: 2, landedAt: null }, 500)).toBe(false);
    expect(scrolledAway({ position: 2, landedAt: 500 }, 500)).toBe(false);
    expect(scrolledAway({ position: 2, landedAt: 500 }, 502)).toBe(false);
  });

  it("is true once the reader scrolls, either way", () => {
    expect(scrolledAway({ position: 2, landedAt: 500 }, 480)).toBe(true);
    expect(scrolledAway({ position: 2, landedAt: 500 }, 503)).toBe(true);
  });
});
