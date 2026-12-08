import "server-only";
import { getActionUserId } from "@/lib/data/auth";
import { reportQuestion } from "@/lib/data/question-log";
import { REPORT_MAX, type ReportResult } from "./types";

export type ReportInput = { logId: string; note: string };

export type ReportDependencies = {
  userId: () => Promise<string | null>;
  save: (logId: number, note: string) => Promise<boolean>;
};

/**
 * A reader's report of a problem with a generated answer (ADR 0031): a short note saved on the
 * answer's row of the private question log. Only the reader who got the answer can report it, and
 * nobody but the owner reads reports.
 */
export function createReport(deps: ReportDependencies) {
  return async function report({ logId, note }: ReportInput): Promise<ReportResult> {
    if (!(await deps.userId())) {
      return { kind: "invalid", problem: "notLoggedIn" };
    }
    const id = Number(logId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { kind: "invalid", problem: "badRequest" };
    }
    const text = note.trim();
    if (text === "") {
      return { kind: "invalid", problem: "empty" };
    }
    if (text.length > REPORT_MAX) {
      return { kind: "invalid", problem: "tooLong" };
    }
    const saved = await deps.save(id, text).catch(() => false);
    return saved ? { kind: "saved" } : { kind: "failed" };
  };
}

/** Saves a report for the logged-in reader. */
export const reportAnswer = createReport({ userId: getActionUserId, save: reportQuestion });
