// What the conversation views show, safe for client components to import: types and limits only.
import type { AnswerParagraphView } from "@/lib/services/ask/types";

/** The longest title a reader may give a conversation, in characters. */
export const TITLE_MAX = 100;
/** How long a new conversation's title is: the start of its first question. */
export const TITLE_FROM_QUESTION = 60;

/** One question of a conversation and how it was answered. */
export type ChatTurn = {
  /** The question's saved message id, or a temporary key before it is saved. */
  key: string;
  question: string;
  /** The verses it was about, "2:1-5"; null for a general question that named none. */
  about: string | null;
  answer:
    | { kind: "answered"; paragraphs: AnswerParagraphView[]; logId: number | null }
    | { kind: "declined" };
};

/** A conversation as its page or panel shows it, oldest turn first. */
export type ConversationView = {
  id: string;
  target: "section" | "general";
  surah: number | null;
  span: string | null;
  title: string;
  turns: ChatTurn[];
};

/** A conversation in the Chat page's list. */
export type ConversationSummary = {
  id: string;
  target: "section" | "general";
  title: string;
  /** For a section conversation: its surah's name in the page's language, and its verses. */
  surahName: string | null;
  span: string | null;
  updatedAt: string;
};
