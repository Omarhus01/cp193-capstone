import { createClient } from "@/lib/supabase/server";

// The private log of readers' own questions, which also holds the limits on asking (ADR 0031,
// supabase/migrations/20261208120000_question_log.sql). Readers can't read it: the two database
// functions are the only way in, and they act on the logged-in reader's own rows.

export type QuestionStart = {
  span: string;
  locale: "en" | "ko";
  question: string;
  /** Answered from the cache, so no search is made and the site-wide limit doesn't apply. */
  cached: boolean;
};

export type StartResult =
  | { status: "ok"; id: number }
  /** This reader asked too many questions in the last minute or day. */
  | { status: "reader_limit" }
  /** The site sent as many questions to the search this minute as Athars allows. */
  | { status: "busy" }
  /** The database refused or could not be reached. */
  | { status: "error" };

/** Logs a question and checks the limits, for the logged-in reader. */
export async function beginQuestion(start: QuestionStart): Promise<StartResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("begin_question", {
    p_span: start.span,
    p_locale: start.locale,
    p_question: start.question,
    p_cached: start.cached,
  });
  if (error || !data || typeof data !== "object") {
    return { status: "error" };
  }
  const { status, id } = data as { status?: string; id?: number };
  if (status === "ok" && typeof id === "number") {
    return { status: "ok", id };
  }
  return status === "reader_limit" || status === "busy" ? { status } : { status: "error" };
}

export type QuestionEnd = {
  outcome: "answered" | "declined" | "unavailable";
  reason: string | null;
  model: string | null;
  searchQuery: string | null;
  searchMs: number | null;
  totalMs: number;
  passageCount: number;
};

/** Records how a question ended. Returns false when nothing was recorded. */
export async function finishQuestion(id: number, end: QuestionEnd): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finish_question", {
    p_id: id,
    p_outcome: end.outcome,
    p_reason: end.reason,
    p_model: end.model,
    p_search_query: end.searchQuery,
    p_search_ms: end.searchMs,
    p_total_ms: end.totalMs,
    p_passage_count: end.passageCount,
  });
  return !error && data === true;
}

/**
 * Saves a reader's note about a generated answer on its row. Returns false when nothing was saved:
 * the row isn't the reader's, wasn't answered, or the database refused.
 */
export async function reportQuestion(id: number, note: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_question", { p_id: id, p_note: note });
  return !error && data === true;
}
