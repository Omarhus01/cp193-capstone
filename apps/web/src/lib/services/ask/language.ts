import type { AnswerLanguage } from "@/lib/domain/qa";

/** Hangul syllables and letters. */
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

/**
 * The language an answer is written in: the question's own (ADR 0033). A question with Hangul in
 * it is answered in Korean, with the project's Korean terms; any other in English. The page's
 * language only sets the buttons and labels around it.
 */
export function answerLanguageOf(question: string): AnswerLanguage {
  return HANGUL.test(question) ? "ko" : "en";
}
