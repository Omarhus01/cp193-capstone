import "server-only";
import type {
  ProviderOutcome,
  ProviderTrace,
  ReaderQuestion,
  RetrievedPassage,
} from "@/lib/domain/qa";
import { parseReply } from "./answer";
import { mergePassages, type AtharsClient } from "./athars";
import type { ChatClient } from "./openrouter";
import { ANSWER_SCHEMA, buildAnswerMessages, spanLabel } from "./prompt";
import type { RetrievalProvider } from "./retrieval";
import { searchQueryFor } from "./translate";

/**
 * The real provider (ADR 0030, 0031): the question in English if it was Korean, two Athars
 * searches, the kept passages, and the model's answer from them only, as a draft for the check
 * step.
 */
/** The answer's token limit: the model's low-effort reasoning counts toward it (ADR 0031). */
export const ANSWER_MAX_TOKENS = 4000;

export function createRetrievalProvider({
  athars,
  chat,
}: {
  athars: AtharsClient;
  chat: ChatClient;
}): RetrievalProvider {
  return {
    async answer(question: ReaderQuestion): Promise<ProviderOutcome> {
      const trace: ProviderTrace = {
        model: null,
        searchQuery: null,
        searchMs: null,
        passageCount: 0,
      };

      const query = await searchQueryFor(chat, question.text);
      if (!query.ok) {
        return { kind: query.error, trace };
      }
      trace.searchQuery = query.query;

      // The verses help the search find passages on them, not on the same words elsewhere.
      const search = await athars.searchBoth(`Quran ${spanLabel(question.span)}: ${query.query}`);
      trace.searchMs = search.ms;
      if (!search.ok) {
        return { kind: search.error, trace };
      }
      const passages = mergePassages(search.optimized, search.plain);
      // The passages the approved explanation cites count too: with them, the model can answer
      // even when the search found nothing.
      trace.passageCount = question.approvedPassages.length + passages.length;
      if (trace.passageCount === 0) {
        return { kind: "noPassages", trace };
      }

      return answerFromPassages({ chat, question, passages, searchQuery: query.query, trace });
    },
  };
}

/**
 * The answer step: the model writes from the passages only (those the approved explanation cites,
 * then the retrieved ones), and its reply is parsed into a draft for the check step. The model comparison (scripts/compare-models.mts) calls it too, so
 * every model is tried with the same prompt and parsing.
 */
export async function answerFromPassages({
  chat,
  question,
  passages,
  searchQuery,
  trace,
  maxTokens = ANSWER_MAX_TOKENS,
}: {
  chat: ChatClient;
  question: ReaderQuestion;
  passages: RetrievedPassage[];
  searchQuery: string;
  trace: ProviderTrace;
  /** The reply's token limit, reasoning included. */
  maxTokens?: number;
}): Promise<ProviderOutcome> {
  const reply = await chat.complete({
    messages: buildAnswerMessages(question, passages, searchQuery),
    temperature: 0.2,
    maxTokens,
    jsonSchema: { name: "answer", schema: ANSWER_SCHEMA },
  });
  if (!reply.ok) {
    return { kind: reply.error, trace };
  }
  const traced = { ...trace, model: reply.model };
  const parsed = parseReply(reply.text);
  if (parsed.kind !== "answer") {
    return { kind: parsed.kind, trace: traced };
  }
  return {
    kind: "draft",
    paragraphs: parsed.paragraphs,
    approved: question.approvedPassages,
    passages,
    trace: traced,
  };
}

/** Used when a key is missing: every question gets the "can't be reached" message. */
export const unconfiguredProvider: RetrievalProvider = {
  async answer() {
    return {
      kind: "unavailable",
      trace: { model: null, searchQuery: null, searchMs: null, passageCount: 0 },
    };
  },
};
