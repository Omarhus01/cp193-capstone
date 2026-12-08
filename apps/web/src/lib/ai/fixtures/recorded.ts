import "server-only";
import { readFileSync } from "node:fs";

/**
 * Recorded provider responses for the unit tests, which make no live calls. See README.md here for
 * how they were recorded; book and answer text is replaced with placeholders.
 */
export function recorded<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), "utf8")) as T;
}

export type FakeCall = { url: string; init: RequestInit; body: unknown };

/**
 * A `fetch` that answers from `respond` and remembers every call. `respond` returns a JSON body
 * (status 200), a Response, or throws to act as a network failure.
 */
export function fakeFetch(respond: (call: FakeCall) => unknown) {
  const calls: FakeCall[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call = {
      url: String(input),
      init,
      body: typeof init.body === "string" ? JSON.parse(init.body) : null,
    };
    calls.push(call);
    const result = await respond(call);
    return result instanceof Response ? result : Response.json(result);
  }) as typeof fetch;
  return { fetch: fetchFn, calls };
}

/** The recorded OpenRouter response, with `content` as the model's reply. */
export function recordedReply(content: string | null) {
  const envelope = recorded<{ choices: { message: { content: string | null } }[] }>(
    "openrouter-answer",
  );
  envelope.choices[0].message.content = content;
  return envelope;
}

/** The Tanzil text of a surah's verses, from content/ (the only Quran text the tests use). */
export function tanzilVerses(surah: number): { surah: number; ayah: number; textAr: string }[] {
  const file = new URL(
    `../../../../../../content/surahs/${String(surah).padStart(3, "0")}/text.json`,
    import.meta.url,
  );
  const { verses } = JSON.parse(readFileSync(file, "utf8")) as {
    verses: { ayah: number; text: string }[];
  };
  return verses.map((v) => ({ surah, ayah: v.ayah, textAr: v.text }));
}
