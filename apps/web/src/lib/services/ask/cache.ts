/**
 * Answers to questions already asked, so a repeated question costs no search (ADR 0031). It lives
 * in the server's memory, so each server instance keeps its own and a restart empties it.
 */
export type AnswerCache<T> = {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function createAnswerCache<T>({
  ttlMs = DAY_MS,
  max = 500,
  now = Date.now,
}: { ttlMs?: number; max?: number; now?: () => number } = {}): AnswerCache<T> {
  // A Map keeps insertion order, so its first key is the oldest entry.
  const entries = new Map<string, { value: T; expires: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) {
        return undefined;
      }
      if (entry.expires <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      entries.delete(key);
      entries.set(key, { value, expires: now() + ttlMs });
      while (entries.size > max) {
        entries.delete(entries.keys().next().value as string);
      }
    },
  };
}

/** The same question about the same verses in the same language, however it is spaced or cased. */
export function cacheKey(span: string, locale: string, question: string): string {
  return [span, locale, normalizeQuestion(question).toLowerCase()].join("|");
}

/** The question as it is logged and asked: trimmed, with single spaces. */
export function normalizeQuestion(question: string): string {
  return question.normalize("NFC").replace(/\s+/g, " ").trim();
}
