import type { VerseText } from "./content";

/** The language of the page a question is asked on; the answer is written in it. */
export type AnswerLanguage = "en" | "ko";

/** Whole verses of one surah that a question is about: the reading section in view (1:1–7). */
export type VerseSpan = { surah: number; from: number; to: number };

/** A question a reader typed about a span, with the Tanzil text of the span's verses. */
export type ReaderQuestion = {
  span: VerseSpan;
  verses: VerseText[];
  text: string;
  language: AnswerLanguage;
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
 * before a reader sees anything (ADR 0031). `passages[i]` is the passage labelled P{i+1}.
 */
export type ProviderOutcome = { trace: ProviderTrace } & (
  | { kind: "draft"; paragraphs: DraftParagraph[]; passages: RetrievedPassage[] }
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

// The mock provider's types, removed with the mock once the real provider replaces it.
/** A verse reference, "<surah>:<verse>" (e.g. "2:60"). */
export type VerseKey = string;
export type Question = { verseKey: VerseKey; text: string; fixedQuestionId?: string };
export type Citation = { sourceId: string; title: string; locator: string };
export type Answer = { text: string; citations: Citation[] };
export type PreparedAnswer = { fixedQuestionId: string; answer: Answer };
export type QaResult =
  { kind: "answered"; answer: Answer } | { kind: "declined"; reason: "noSupportingSources" };
