import { describe, expect, it } from "vitest";
import {
  DEFAULT_RECITER,
  IDLE,
  RECITERS,
  currentVerse,
  isReciterId,
  recitationStep,
  verseAudioUrl,
  type RecitationState,
} from "./recitation";

describe("verseAudioUrl", () => {
  it.each([
    ["husary", "Husary_128kbps"],
    ["alafasy", "Alafasy_128kbps"],
    ["abdul-basit", "Abdul_Basit_Murattal_192kbps"],
    ["minshawi", "Minshawy_Murattal_128kbps"],
  ] as const)("builds %s's file for a verse from its folder", (reciter, folder) => {
    expect(verseAudioUrl(reciter, { surah: 1, ayah: 1 })).toBe(
      `https://everyayah.com/data/${folder}/001001.mp3`,
    );
    expect(verseAudioUrl(reciter, { surah: 2, ayah: 5 })).toBe(
      `https://everyayah.com/data/${folder}/002005.mp3`,
    );
    expect(verseAudioUrl(reciter, { surah: 114, ayah: 6 })).toBe(
      `https://everyayah.com/data/${folder}/114006.mp3`,
    );
  });

  it("pads to three digits without cutting longer numbers", () => {
    expect(verseAudioUrl("husary", { surah: 2, ayah: 286 })).toMatch(/\/002286\.mp3$/);
  });
});

describe("reciters", () => {
  it("are four, with Husary as the default", () => {
    expect(RECITERS.map((r) => r.id)).toEqual(["husary", "alafasy", "abdul-basit", "minshawi"]);
    expect(DEFAULT_RECITER).toBe("husary");
  });

  it("knows only their ids", () => {
    expect(isReciterId("alafasy")).toBe(true);
    expect(isReciterId("Alafasy_128kbps")).toBe(false);
    expect(isReciterId(undefined)).toBe(false);
  });
});

describe("recitationStep", () => {
  const first = [
    { surah: 1, ayah: 1 },
    { surah: 1, ayah: 2 },
  ];
  const second = [{ surah: 1, ayah: 3 }];
  const listen = (section: number, verses = first) =>
    ({ type: "listen", section, verses }) as const;

  it("starts a section at its first verse", () => {
    const state = recitationStep(IDLE, listen(1));
    expect(state).toEqual({ status: "playing", section: 1, verses: first, index: 0 });
    expect(currentVerse(state)).toEqual({ surah: 1, ayah: 1 });
  });

  it("plays the next verse when one ends, and stops after the last", () => {
    let state = recitationStep(IDLE, listen(1));
    state = recitationStep(state, { type: "ended" });
    expect(currentVerse(state)).toEqual({ surah: 1, ayah: 2 });
    expect(state.status).toBe("playing");
    state = recitationStep(state, { type: "ended" });
    expect(state).toEqual(IDLE);
    expect(currentVerse(state)).toBeNull();
  });

  it("pauses, and resumes on the same verse", () => {
    let state = recitationStep(recitationStep(IDLE, listen(1)), { type: "ended" });
    state = recitationStep(state, { type: "pause" });
    expect(state).toMatchObject({ status: "paused", index: 1 });
    // An "ended" that arrives while paused changes nothing.
    expect(recitationStep(state, { type: "ended" })).toBe(state);
    state = recitationStep(state, listen(1));
    expect(state).toMatchObject({ status: "playing", section: 1, index: 1 });
  });

  it("plays one section at a time: another section starts over at its own first verse", () => {
    let state: RecitationState = recitationStep(IDLE, listen(1));
    state = recitationStep(state, listen(2, second));
    expect(state).toEqual({ status: "playing", section: 2, verses: second, index: 0 });
    // Pausing one and pressing another's Listen doesn't resume the first.
    state = recitationStep(recitationStep(state, { type: "pause" }), listen(1));
    expect(state).toMatchObject({ section: 1, index: 0 });
  });

  it("marks the section whose audio failed, and clears it on the next press", () => {
    let state = recitationStep(recitationStep(IDLE, listen(1)), { type: "failed" });
    expect(state).toEqual({ status: "idle", failedSection: 1 });
    state = recitationStep(state, listen(1));
    expect(state).toMatchObject({ status: "playing", index: 0 });
    expect(state).not.toHaveProperty("failedSection");
  });

  it("stops without an error", () => {
    const state = recitationStep(recitationStep(IDLE, listen(1)), { type: "stop" });
    expect(state).toEqual(IDLE);
  });

  it("does nothing for a section with no verses", () => {
    expect(recitationStep(IDLE, listen(1, []))).toEqual(IDLE);
  });
});
