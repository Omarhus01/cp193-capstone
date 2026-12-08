import type { Passage, VerseText } from "./content";

/** The language an answer is written in: the question's own (Korean when it has Hangul). */
export type AnswerLanguage = "en" | "ko";

/** Whole verses of one surah that a question is about: the section in view (1:1–7), or verses it names. */
export type VerseSpan = { surah: number; from: number; to: number };

/**
 * An earlier message of the conversation, sent with a follow-up question (ADR 0033): to the model
 * as an earlier message, and to the optimized Athars search as chat history. Background only, never
 * a source.
 */
export type HistoryTurn = { role: "user" | "assistant"; content: string };

/** The question as the provider gets it before the sources are found: its text and the history. */
export type QuestionToRead = { text: string; history: HistoryTurn[] };

/**
 * What the read step made of a question: the English text for the search (the question itself
 * when it isn't in Korean), and the verses the model says it names ("2:255", "2:1-5"), unchecked.
 */
export type ReadQuestion =
  | { ok: true; searchQuery: string; translated: boolean; verses: string[] }
  | { ok: false; error: "busy" | "unavailable" };

/**
 * A point of the section's published explanation, given to the model as approved background: the
 * page language's text, with the English on Korean pages, and the verse of a related-verse point.
 */
export type ApprovedPoint = { text: string; english: string | null; verse: string | null };

/**
 * A passage the section's published explanation cites, as the model reads it (ADR 0031): the
 * source record the surah page shows, and its text for the model: the stored excerpt and summary,
 * and the approved points that cite it.
 */
export type ApprovedPassage = { passage: Passage; text: string };

/**
 * A question a reader typed, with the verses it is about and their Tanzil text: the section in
 * view, and any verses the question names. A general question with no verse has none.
 */
export type ReaderQuestion = {
  spans: VerseSpan[];
  verses: VerseText[];
  text: string;
  /** The English sent to the search: the question itself unless it was translated. */
  searchQuery: string;
  language: AnswerLanguage;
  /** The published explanation of those verses' sections; empty when they have none. */
  explanation: ApprovedPoint[];
  /** The passages that explanation cites, which the answer may cite too; empty when it has none. */
  approvedPassages: ApprovedPassage[];
  /** The last turns of the conversation, oldest first; empty for a first question. */
  history: HistoryTurn[];
};

/**
 * A passage the Athars search returned (ADR 0021), as the search describes it. The source chip is
 * built from these fields, never from the model's text.
 */
export type RetrievedPassage = {
  /** Athars' id for the passage. */
  id: string;
  /** Shamela's id for the book, when the search gives one. */
  bookId: number | null;
  bookName: string;
  author: string;
  /** Shamela's category of the book (التفسير, كتب السنة…). */
  category: string;
  /** The volume, or the book's title for a book in one volume, as Shamela writes it. */
  partTitle: string | null;
  /** Shamela's id for the page where the passage starts. */
  startPageId: number | null;
  /** The printed pages the passage covers, first and last. */
  pages: [number, number] | null;
  textAr: string;
};

/** The most passages one paragraph of an answer may cite (ADR 0033): the prompt asks for it, the check declines more. */
export const MAX_CITATIONS = 4;

/** A paragraph of a model's answer, with the labels (P1, P2…) of the passages it cites. */
export type DraftParagraph = { text: string; cites: string[] };

/** How the provider worked on a question, for the private log. */
export type ProviderTrace = {
  /** The model that wrote the answer, as OpenRouter reports it. */
  model: string | null;
  /** The English text sent to the search (the question itself when it was not in Korean). */
  searchQuery: string | null;
  /** How long the two searches took together, in milliseconds. */
  searchMs: number | null;
  /** How many passages the model was given. */
  passageCount: number;
};

/**
 * What the provider made of a question. A draft is not yet an answer: lib/services/ask checks it
 * before a reader sees anything (ADR 0031). The labels run over the approved passages first, then
 * the search's: `approved[i]` is P{i+1}, and `passages[i]` is P{approved.length + i + 1}.
 */
export type ProviderOutcome = { trace: ProviderTrace } & (
  | {
      kind: "draft";
      paragraphs: DraftParagraph[];
      approved: ApprovedPassage[];
      passages: RetrievedPassage[];
    }
  /** The model said the passages don't support an answer. */
  | { kind: "cannotAnswer" }
  /** The search found no passage in the kept categories. */
  | { kind: "noPassages" }
  /** The model's reply was not the JSON it was asked for. */
  | { kind: "malformed" }
  /** The search or the model refused because of its rate limit. */
  | { kind: "busy" }
  /** The search or the model could not be reached, or failed. */
  | { kind: "unavailable" }
);
