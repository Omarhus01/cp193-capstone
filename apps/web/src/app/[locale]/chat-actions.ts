"use server";

import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import { loginRedirectPath, safeNextPath } from "@/lib/services/auth/paths";
import type { AskTarget } from "@/lib/services/ask/types";
import {
  askInConversation,
  removeConversation,
  renameConversation,
  type ManageResult,
} from "@/lib/services/chat/conversation";
import type { ChatTurn } from "@/lib/services/chat/types";

/**
 * A reader whose session ended is sent to log in, then back to the page the form was on (the
 * form's `next` field, checked by safeNextPath).
 */
function sendToLogin(formData: FormData): never {
  const locale = formData.get("locale");
  const pageLocale = isLocale(locale) ? locale : routing.defaultLocale;
  redirect(loginRedirectPath(pageLocale, safeNextPath(formData.get("next"), pageLocale)));
}

/** Why the last question has no turn: a limit, an outage, or a question that couldn't be sent. */
export type ChatProblem =
  | { kind: "limited" }
  | { kind: "unavailable" }
  | { kind: "invalid"; problem: "tooShort" | "tooLong" | "badRequest" };

/**
 * A conversation's state on the page: its id once saved, its turns (oldest first), the verses
 * of the latest question (so phones show the conversation under that section), and what went
 * wrong with the last question, if anything.
 */
export type ChatState = {
  conversationId: string | null;
  turns: ChatTurn[];
  latestSpan: string | null;
  problem: ChatProblem | null;
  /** True when the last answer couldn't be saved: it shows, but won't be there next time. */
  unsaved: boolean;
};

/**
 * A reader's question in a conversation (ADR 0033), from a surah page's section box or the Chat
 * page. The service checks that the reader is logged in; a reader whose session ended is sent to
 * log in.
 */
export async function askChat(previous: ChatState, formData: FormData): Promise<ChatState> {
  const span = String(formData.get("span") ?? "");
  const target: AskTarget =
    formData.get("target") === "section" ? { kind: "section", span } : { kind: "general" };
  const conversationId = String(formData.get("conversationId") ?? "") || null;
  const outcome = await askInConversation({
    conversationId,
    target,
    locale: String(formData.get("locale") ?? ""),
    question: String(formData.get("question") ?? ""),
  });
  if (outcome.kind === "turn" || outcome.kind === "unsaved") {
    return {
      conversationId: outcome.kind === "turn" ? outcome.conversationId : previous.conversationId,
      turns: [...previous.turns, outcome.turn],
      latestSpan: target.kind === "section" ? span : previous.latestSpan,
      problem: null,
      unsaved: outcome.kind === "unsaved",
    };
  }
  if (outcome.kind === "invalid") {
    const { problem } = outcome;
    if (problem === "notLoggedIn") {
      sendToLogin(formData);
    }
    return { ...previous, problem: { kind: "invalid", problem }, unsaved: false };
  }
  return { ...previous, problem: outcome, unsaved: false };
}

/** Renames one of the reader's conversations. */
export async function renameChat(id: string, title: string): Promise<ManageResult> {
  return renameConversation(id, title);
}

/** Deletes one of the reader's conversations. */
export async function deleteChat(id: string): Promise<ManageResult> {
  return removeConversation(id);
}
