"use server";

import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import { askQuestion } from "@/lib/services/ask/ask";
import { reportAnswer } from "@/lib/services/ask/report";
import type { AskResult, ReportResult } from "@/lib/services/ask/types";
import { loginRedirectPath, safeNextPath } from "@/lib/services/auth/paths";

/**
 * A reader whose session ended is sent to log in, then back to the page the form was on (the
 * form's `next` field, checked by safeNextPath).
 */
function sendToLogin(formData: FormData): never {
  const locale = formData.get("locale");
  const pageLocale = isLocale(locale) ? locale : routing.defaultLocale;
  redirect(loginRedirectPath(pageLocale, safeNextPath(formData.get("next"), pageLocale)));
}

/** The ask box's state: the last question asked, the verses it was about, and its result. */
export type AskState = { question: string; span: string; result: AskResult | null };

/**
 * A reader's own question on the surah page (ADR 0031). askQuestion checks that the reader is
 * logged in; a reader whose session ended is sent to log in.
 */
export async function ask(_previous: AskState, formData: FormData): Promise<AskState> {
  const question = String(formData.get("question") ?? "");
  const span = String(formData.get("span") ?? "");
  const locale = String(formData.get("locale") ?? "");
  const result = await askQuestion({ span, locale, question });
  if (result.kind === "invalid" && result.problem === "notLoggedIn") {
    sendToLogin(formData);
  }
  return { question: question.trim(), span, result };
}

/** The report form's state: the result of the last report sent. */
export type ReportState = { result: ReportResult | null };

/**
 * A reader's report of a problem with a generated answer (ADR 0031). reportAnswer checks that the
 * reader is logged in and saves the note on the answer's row of the private question log. A
 * reader whose session ended is sent to log in.
 */
export async function report(_previous: ReportState, formData: FormData): Promise<ReportState> {
  const result = await reportAnswer({
    logId: String(formData.get("logId") ?? ""),
    note: String(formData.get("note") ?? ""),
  });
  if (result.kind === "invalid" && result.problem === "notLoggedIn") {
    sendToLogin(formData);
  }
  return { result };
}
