// Recitation of a section's verses, streamed from EveryAyah one verse at a time (ADR 0034). The
// recitation is the Arabic Quran itself, so it is the same on the English and Korean pages.

import type { VerseRef } from "@/lib/domain/content";

/** The four murattal reciters a reader can pick, each with its folder on EveryAyah. */
export const RECITERS = [
  { id: "husary", folder: "Husary_128kbps" },
  { id: "alafasy", folder: "Alafasy_128kbps" },
  { id: "abdul-basit", folder: "Abdul_Basit_Murattal_192kbps" },
  { id: "minshawi", folder: "Minshawy_Murattal_128kbps" },
] as const;

export type ReciterId = (typeof RECITERS)[number]["id"];

export const DEFAULT_RECITER: ReciterId = "husary";

export function isReciterId(value: string | undefined): value is ReciterId {
  return RECITERS.some((reciter) => reciter.id === value);
}

const EVERYAYAH = "https://everyayah.com/data";

const threeDigits = (n: number) => String(n).padStart(3, "0");

/** One verse's recording: `https://everyayah.com/data/<folder>/SSSVVV.mp3`, e.g. 002005.mp3. */
export function verseAudioUrl(reciter: ReciterId, { surah, ayah }: VerseRef): string {
  const { folder } = RECITERS.find((r) => r.id === reciter) ?? RECITERS[0];
  return `${EVERYAYAH}/${folder}/${threeDigits(surah)}${threeDigits(ayah)}.mp3`;
}

/**
 * What the page's one player is doing. While a section plays or is paused, `index` is the verse
 * being recited. `failedSection` marks the section whose audio couldn't load, until the next press.
 */
export type RecitationState =
  | { status: "idle"; failedSection?: number }
  | { status: "playing" | "paused"; section: number; verses: VerseRef[]; index: number };

export type RecitationEvent =
  /** The reader pressed Listen on a section. */
  | { type: "listen"; section: number; verses: VerseRef[] }
  | { type: "pause" }
  /** The current verse finished. */
  | { type: "ended" }
  /** The current verse's file couldn't load or play. */
  | { type: "failed" }
  /** Stop without an error: the reader changed the reciter. */
  | { type: "stop" };

export const IDLE: RecitationState = { status: "idle" };

/**
 * The play order. Listen starts a section at its first verse, or resumes it if it was paused there;
 * another section's Listen replaces it, so only one plays at a time. Each verse that ends moves to
 * the next, and the last one stops.
 */
export function recitationStep(state: RecitationState, event: RecitationEvent): RecitationState {
  switch (event.type) {
    case "listen":
      if (event.verses.length === 0) {
        return IDLE;
      }
      if (state.status === "paused" && state.section === event.section) {
        return { ...state, status: "playing" };
      }
      return { status: "playing", section: event.section, verses: event.verses, index: 0 };
    case "pause":
      return state.status === "playing" ? { ...state, status: "paused" } : state;
    case "ended":
      if (state.status !== "playing") {
        return state;
      }
      return state.index + 1 < state.verses.length ? { ...state, index: state.index + 1 } : IDLE;
    case "failed":
      return state.status === "idle" ? state : { status: "idle", failedSection: state.section };
    case "stop":
      return IDLE;
  }
}

/** The verse being recited (or paused on), if any. */
export function currentVerse(state: RecitationState): VerseRef | null {
  return state.status === "idle" ? null : state.verses[state.index];
}
