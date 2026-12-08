import "server-only";
import type { Locale } from "@/i18n/locale";
import type { Conversation, NewMessage, SavedMessage } from "@/lib/domain/chat";
import { getActionUserId } from "@/lib/data/auth";
import {
  addMessages,
  createConversation,
  deleteConversation,
  getConversation,
  getMessages,
  latestSectionConversation,
  listConversations,
  updateConversation,
} from "@/lib/data/conversations";
import { askQuestion, type AskInput } from "@/lib/services/ask/ask";
import { normalizeQuestion } from "@/lib/services/ask/cache";
import { parseSpan } from "@/lib/services/ask/span";
import type { AskResult, AskTarget } from "@/lib/services/ask/types";
import { loadSurahLinks } from "@/lib/services/surah-list";
import { answerText, historyFrom, turnsFrom } from "./history";
import { savedAnswerOf } from "./saved-answer";
import {
  TITLE_FROM_QUESTION,
  TITLE_MAX,
  type ChatTurn,
  type ConversationSummary,
  type ConversationView,
} from "./types";
import { widenSpan } from "./span";

// Readers' saved conversations (ADR 0033): the one engine (lib/services/ask) with the
// conversation around it. A question goes with the conversation's last turns; a question that
// was answered or declined is saved with its answer, so the conversation reopens on any device.
// A question stopped by a limit or an outage isn't saved: the reader asks it again.

export type ChatInput = {
  /** The conversation to continue; null to start one with this question. */
  conversationId: string | null;
  target: AskTarget;
  locale: string;
  question: string;
};

export type ChatOutcome =
  | { kind: "turn"; conversationId: string; turn: ChatTurn }
  | Exclude<AskResult, { kind: "answered" | "declined" }>
  /** The answer was made but couldn't be saved; it is still shown. */
  | { kind: "unsaved"; turn: ChatTurn };

export type ChatDependencies = {
  userId: () => Promise<string | null>;
  ask: (input: AskInput) => Promise<AskResult>;
  getConversation: (id: string) => Promise<Conversation | null>;
  getMessages: (id: string) => Promise<SavedMessage[]>;
  createConversation: typeof createConversation;
  addMessages: (id: string, messages: readonly NewMessage[]) => Promise<boolean>;
  updateConversation: typeof updateConversation;
};

/** Asks a question in a conversation, continuing it or starting one, and saves the turn. */
export function createChat(deps: ChatDependencies) {
  return async function chat(input: ChatInput): Promise<ChatOutcome> {
    if (!(await deps.userId())) {
      return { kind: "invalid", problem: "notLoggedIn" };
    }
    const section = input.target.kind === "section" ? parseSpan(input.target.span) : null;
    if (input.target.kind === "section" && !section) {
      return { kind: "invalid", problem: "badRequest" };
    }

    if (input.conversationId !== null && !isId(input.conversationId)) {
      return { kind: "invalid", problem: "badRequest" };
    }
    const existing = input.conversationId
      ? await deps.getConversation(input.conversationId).catch(() => null)
      : null;
    if (input.conversationId && !existing) {
      // Deleted elsewhere, or not this reader's.
      return { kind: "invalid", problem: "badRequest" };
    }
    if (existing && !sameTarget(existing, section)) {
      return { kind: "invalid", problem: "badRequest" };
    }
    const history = existing
      ? historyFrom(await deps.getMessages(existing.id).catch(() => []))
      : [];

    const result = await deps.ask({
      target: input.target,
      locale: input.locale,
      question: input.question,
      history,
    });
    if (result.kind !== "answered" && result.kind !== "declined") {
      return result;
    }

    const question = normalizeQuestion(input.question);
    const turn: ChatTurn = {
      key: `new-${result.logId}`,
      question,
      about: result.about,
      answer:
        result.kind === "answered"
          ? { kind: "answered", paragraphs: result.paragraphs, logId: result.logId }
          : { kind: "declined" },
    };

    const conversationId =
      existing?.id ??
      (await deps
        .createConversation({
          target: section ? "section" : "general",
          surah: section?.surah ?? null,
          span: input.target.kind === "section" ? input.target.span : null,
          title: titleFrom(question),
        })
        .catch(() => null));
    if (!conversationId) {
      return { kind: "unsaved", turn };
    }
    const saved = await deps
      .addMessages(conversationId, [
        {
          role: "user",
          text: question,
          span: result.about,
          sources: null,
          outcome: null,
          logId: null,
        },
        {
          role: "assistant",
          text: result.kind === "answered" ? answerText(result.paragraphs) : "",
          span: result.about,
          sources: result.kind === "answered" ? savedAnswerOf(result.paragraphs) : null,
          outcome: result.kind,
          logId: result.logId,
        },
      ])
      .catch(() => false);
    if (!saved) {
      return { kind: "unsaved", turn };
    }
    if (existing?.span && input.target.kind === "section") {
      const wider = widenSpan(existing.span, input.target.span);
      if (wider && wider !== existing.span) {
        await deps.updateConversation(existing.id, { span: wider }).catch(() => false);
      }
    }
    return { kind: "turn", conversationId, turn };
  };
}

/** A section conversation continues only with questions about its own surah; a general one, general ones. */
function sameTarget(conversation: Conversation, section: ReturnType<typeof parseSpan>): boolean {
  return conversation.target === "section"
    ? section !== null && section.surah === conversation.surah
    : section === null;
}

/** A new conversation's title: the start of its first question. */
export function titleFrom(question: string): string {
  return question.length > TITLE_FROM_QUESTION
    ? `${question.slice(0, TITLE_FROM_QUESTION - 1).trimEnd()}…`
    : question;
}

/** Asks in a conversation for the logged-in reader. */
export const askInConversation = createChat({
  userId: getActionUserId,
  ask: askQuestion,
  getConversation,
  getMessages,
  createConversation,
  addMessages,
  updateConversation,
});

/** One of the reader's conversations with its turns, or null when it isn't theirs. */
export async function loadConversation(id: string): Promise<ConversationView | null> {
  const conversation = isId(id) ? await getConversation(id) : null;
  return conversation ? viewOf(conversation) : null;
}

/** The reader's latest conversation from this surah's page, so it reopens on their next visit. */
export async function loadSectionConversation(surah: number): Promise<ConversationView | null> {
  const conversation = await latestSectionConversation(surah);
  return conversation ? viewOf(conversation) : null;
}

async function viewOf(conversation: Conversation): Promise<ConversationView> {
  const { id, target, surah, span, title } = conversation;
  return { id, target, surah, span, title, turns: turnsFrom(await getMessages(id)) };
}

/** The reader's conversations for the Chat page's list, the most recently used first. */
export async function loadConversationList(locale: Locale): Promise<ConversationSummary[]> {
  const [conversations, links] = await Promise.all([listConversations(), loadSurahLinks(locale)]);
  const names = new Map(links.map((link) => [link.number, link.name]));
  return conversations.map(({ id, target, title, surah, span, updatedAt }) => ({
    id,
    target,
    title,
    surahName: surah !== null ? (names.get(surah) ?? null) : null,
    span,
    updatedAt,
  }));
}

export type ManageResult = { kind: "done" } | { kind: "failed" } | { kind: "invalid" };

/** Renames one of the reader's conversations. */
export async function renameConversation(id: string, title: string): Promise<ManageResult> {
  const name = normalizeQuestion(title);
  if (!(await getActionUserId()) || !isId(id) || name === "" || name.length > TITLE_MAX) {
    return { kind: "invalid" };
  }
  return (await updateConversation(id, { title: name }).catch(() => false))
    ? { kind: "done" }
    : { kind: "failed" };
}

/** Deletes one of the reader's conversations and its messages. */
export async function removeConversation(id: string): Promise<ManageResult> {
  if (!(await getActionUserId()) || !isId(id)) {
    return { kind: "invalid" };
  }
  return (await deleteConversation(id).catch(() => false)) ? { kind: "done" } : { kind: "failed" };
}

/** A conversation id as the database makes them (a UUID). */
export function isId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
