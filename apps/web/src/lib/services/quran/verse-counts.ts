import metadata from "../../../../../../content/quran-metadata.json";

// How many verses each surah has, from Tanzil's metadata (content/quran-metadata.json), so a verse
// number a reader or the model writes can be checked before it is used or linked (ADR 0033).

const counts: ReadonlyMap<number, number> = new Map(
  metadata.surahs.map(({ number, verseCount }) => [number, verseCount]),
);

/** The number of verses in the surah, or null when there is no such surah. */
export function verseCount(surah: number): number | null {
  return counts.get(surah) ?? null;
}

/** True when the surah has every verse from `from` to `to`. */
export function versesExist(surah: number, from: number, to: number = from): boolean {
  const count = verseCount(surah);
  return count !== null && Number.isInteger(from) && from >= 1 && to >= from && to <= count;
}
