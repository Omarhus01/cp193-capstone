// What the ask box shows, safe for client components to import: types and limits only, no server
// code (the questions themselves are answered in ./ask.ts, on the server).
import type { AnswerParagraphView } from "./sources";

export type { AnswerSegment } from "./check";
export type { AnswerParagraphView } from "./sources";

/** The shortest and longest question a reader may ask, in characters. */
export const QUESTION_MIN = 3;
export const QUESTION_MAX = 500;

/**
 * What a question is aimed at (ADR 0033): a section of a surah page, "2:1-5" (its verses, approved
 * explanation and passages), or a general question from the Chat page.
 */
export type AskTarget = { kind: "section"; span: string } | { kind: "general" };

/**
 * What the reader sees after asking (ADR 0031). A decline's reason is logged, not shown: the reader
 * gets one polite message. `logId` is the question's row in the question log, which a report is
 * saved on; `about` the verses the question was about, "2:1-5" (the section, else the first verse
 * it named), or null for a general question that named none.
 */
export type AskResult =
  | { kind: "answered"; paragraphs: AnswerParagraphView[]; logId: number; about: string | null }
  | { kind: "declined"; logId: number; about: string | null }
  /** A limit was reached: "try again shortly". */
  | { kind: "limited" }
  /** The search or the model can't be reached. */
  | { kind: "unavailable" }
  | { kind: "invalid"; problem: "notLoggedIn" | "tooShort" | "tooLong" | "badRequest" };

/** The longest note a reader may send when reporting a problem with an answer. */
export const REPORT_MAX = 1000;

/** What the reader sees after reporting a problem with an answer. */
export type ReportResult =
  | { kind: "saved" }
  /** The note couldn't be saved: the database refused or can't be reached. */
  | { kind: "failed" }
  | { kind: "invalid"; problem: "notLoggedIn" | "empty" | "tooLong" | "badRequest" };
