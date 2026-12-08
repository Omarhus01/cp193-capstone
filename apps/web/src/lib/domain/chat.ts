// A reader's saved conversations of their own questions (ADR 0033), as the database keeps them:
// private to the reader, deleted with their account.

/** Asked from a surah page's section box, or on the Chat page. */
export type ConversationTarget = "section" | "general";

export type Conversation = {
  id: string;
  target: ConversationTarget;
  /** The surah of a section conversation; null for a general one. */
  surah: number | null;
  /** The verses a section conversation's questions were about, "2:1-20"; null for a general one. */
  span: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * A question or an answer. An answer's `sources` is the answer as shown (paragraphs, quotes,
 * verse links, source chips), unchecked here: lib/services reads it.
 */
export type SavedMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** The verses the question was about, "2:1-5"; null when it named none. */
  span: string | null;
  sources: unknown;
  /** How the question ended (answers only). */
  outcome: "answered" | "declined" | null;
  /** The question's row in the private question log, which "Report a problem" saves on. */
  logId: number | null;
  createdAt: string;
};

export type NewMessage = Omit<SavedMessage, "id" | "createdAt">;
