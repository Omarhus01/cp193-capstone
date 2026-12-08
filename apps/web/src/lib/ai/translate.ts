import "server-only";
import type { ChatClient } from "./openrouter";

/** Hangul syllables and letters. */
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

/** The translation's token limit, reasoning included. */
export const TRANSLATION_MAX_TOKENS = 1500;

export function containsHangul(text: string): boolean {
  return HANGUL.test(text);
}

const INSTRUCTIONS = [
  "Translate the user's question from Korean into English.",
  "Keep surah names, verse numbers and Arabic or transliterated terms as they are.",
  "Write الله and 알라 as Allah.",
  "Reply with the English question only: no notes, no quotation marks, no answer.",
].join(" ");

export type SearchQuery =
  { ok: true; query: string; translated: boolean } | { ok: false; error: "busy" | "unavailable" };

/**
 * The text sent to the search. Athars takes Arabic or English only, so a question with Korean in
 * it is translated to English first; any other question is sent as it is.
 */
export async function searchQueryFor(chat: ChatClient, question: string): Promise<SearchQuery> {
  if (!containsHangul(question)) {
    return { ok: true, query: question, translated: false };
  }
  const result = await chat.complete({
    messages: [
      { role: "system", content: INSTRUCTIONS },
      { role: "user", content: question },
    ],
    temperature: 0,
    // Room for the model's low-effort reasoning, which counts toward the limit, and the question.
    maxTokens: TRANSLATION_MAX_TOKENS,
  });
  if (!result.ok) {
    return result;
  }
  const query = result.text.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  return query ? { ok: true, query, translated: true } : { ok: false, error: "unavailable" };
}
