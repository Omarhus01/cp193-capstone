import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  PREFERENCE_COOKIES,
  parsePreferences,
  preferenceCookie,
} from "./preferences";

const cookies = (values: Record<string, string>) => (name: string) => values[name];

/** The name and value a document.cookie string sets. */
const pairOf = (cookie: string) => cookie.split(";")[0].split("=") as [string, string];

describe("parsePreferences", () => {
  it("starts with English hidden, pronunciation shown and Husary reciting", () => {
    const expected = { showEnglish: false, showPronunciation: true, reciter: "husary" };
    expect(parsePreferences(cookies({}))).toEqual(expected);
    expect(DEFAULT_PREFERENCES).toEqual(expected);
  });

  it("reads the stored choices", () => {
    expect(
      parsePreferences(
        cookies({
          [PREFERENCE_COOKIES.showEnglish]: "1",
          [PREFERENCE_COOKIES.showPronunciation]: "0",
          [PREFERENCE_COOKIES.reciter]: "alafasy",
        }),
      ),
    ).toEqual({ showEnglish: true, showPronunciation: false, reciter: "alafasy" });
  });

  it("ignores values it doesn't know", () => {
    expect(parsePreferences(cookies({ [PREFERENCE_COOKIES.showEnglish]: "yes" }))).toEqual(
      DEFAULT_PREFERENCES,
    );
  });

  it("falls back to Husary for an unknown reciter", () => {
    for (const value of ["sudais", "Alafasy_128kbps", ""]) {
      expect(parsePreferences(cookies({ [PREFERENCE_COOKIES.reciter]: value })).reciter).toBe(
        "husary",
      );
    }
  });
});

describe("preferenceCookie", () => {
  it("stores a choice for a year on every path", () => {
    expect(preferenceCookie("showEnglish", true)).toBe(
      "qe-show-english=1; Path=/; Max-Age=31536000; SameSite=Lax",
    );
    expect(preferenceCookie("showPronunciation", false)).toMatch(/^qe-show-pronunciation=0;/);
  });

  it("stores the reciter by its id", () => {
    expect(preferenceCookie("reciter", "minshawi")).toBe(
      "qe-reciter=minshawi; Path=/; Max-Age=31536000; SameSite=Lax",
    );
  });

  it("round-trips through parsePreferences", () => {
    const [name, value] = pairOf(preferenceCookie("showEnglish", true));
    expect(parsePreferences(cookies({ [name]: value })).showEnglish).toBe(true);
    const [reciterName, reciter] = pairOf(preferenceCookie("reciter", "abdul-basit"));
    expect(parsePreferences(cookies({ [reciterName]: reciter })).reciter).toBe("abdul-basit");
  });
});
