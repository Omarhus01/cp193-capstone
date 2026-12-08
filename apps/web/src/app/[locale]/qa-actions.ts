"use server";

import { askQuestion } from "@/lib/services/ask/ask";
import type { AskResult } from "@/lib/services/ask/types";

/** The ask box's state: the last question asked, the verses it was about, and its result. */
export type AskState = { question: string; span: string; result: AskResult | null };

/**
 * A reader's own question on the surah page (ADR 0031). askQuestion checks that the reader is
 * logged in; the page itself is for logged-in readers only.
 */
export async function ask(_previous: AskState, formData: FormData): Promise<AskState> {
  const question = String(formData.get("question") ?? "");
  const span = String(formData.get("span") ?? "");
  const locale = String(formData.get("locale") ?? "");
  const result = await askQuestion({ span, locale, question });
  return { question: question.trim(), span, result };
}
