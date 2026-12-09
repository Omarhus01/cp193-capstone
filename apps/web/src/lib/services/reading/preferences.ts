// The reader's choices on the surah page, kept in cookies so they survive reloads, navigation and
// the language switch, and so the server renders the page in the chosen state (ADR 0014).

import { DEFAULT_RECITER, isReciterId, type ReciterId } from "./recitation";

export type ReadingPreferences = {
  /** Korean pages: show the English explanation under the Korean. */
  showEnglish: boolean;
  /** Show the transliteration line under the Arabic, when the content has one. */
  showPronunciation: boolean;
  /** Whose recitation the Listen buttons play (ADR 0034). */
  reciter: ReciterId;
};

/** The preferences that are on/off switches. */
export type SwitchPreference = "showEnglish" | "showPronunciation";

export const DEFAULT_PREFERENCES: ReadingPreferences = {
  showEnglish: false,
  showPronunciation: true,
  reciter: DEFAULT_RECITER,
};

export const PREFERENCE_COOKIES = {
  showEnglish: "qe-show-english",
  showPronunciation: "qe-show-pronunciation",
  reciter: "qe-reciter",
} as const satisfies Record<keyof ReadingPreferences, string>;

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Reads the preferences from cookie values: "1" or "0" for a switch, a reciter's id for the
 * reciter. Anything else keeps the default.
 */
export function parsePreferences(cookie: (name: string) => string | undefined): ReadingPreferences {
  const readSwitch = (key: SwitchPreference) => {
    const value = cookie(PREFERENCE_COOKIES[key]);
    return value === "1" ? true : value === "0" ? false : DEFAULT_PREFERENCES[key];
  };
  const reciter = cookie(PREFERENCE_COOKIES.reciter);
  return {
    showEnglish: readSwitch("showEnglish"),
    showPronunciation: readSwitch("showPronunciation"),
    reciter: isReciterId(reciter) ? reciter : DEFAULT_PREFERENCES.reciter,
  };
}

/** The document.cookie string that stores one preference for a year. */
export function preferenceCookie<K extends keyof ReadingPreferences>(
  key: K,
  value: ReadingPreferences[K],
): string {
  const stored = typeof value === "boolean" ? (value ? 1 : 0) : value;
  return `${PREFERENCE_COOKIES[key]}=${stored}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`;
}
