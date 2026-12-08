import "server-only";
import type {
  ProviderOutcome,
  ProviderTrace,
  ReaderQuestion,
  ReadQuestion,
  RetrievedPassage,
} from "@/lib/domain/qa";
import { parseReply } from "./answer";
import { mergePassages, type AtharsClient } from "./athars";
import type { ChatClient } from "./openrouter";
import { ANSWER_SCHEMA, buildAnswerMessages, spanLabel } from "./prompt";
import type { RetrievalProvider } from "./retrieval";
import { readQuestion } from "./translate";

/** The answer's token limit: the model's low-effort reasoning counts toward it (ADR 0031). */
export const ANSWER_MAX_TOKENS = 4000;

/**
 * The real provider (ADR 0030, 0031, 0033): the read step (English for the search, the verses the
 * question names), then two Athars searches with the conversation's last turns, the kept passages,
 * and the model's answer from them only, as a draft for the check step.
 */
export function createRetrievalProvider({
  athars,
  chat,
}: {
  athars: AtharsClient;
  chat: ChatClient;
}): RetrievalProvider {
  return {
    read: (question) => readQuestion(chat, question),
    async answer(question: ReaderQuestion): Promise<ProviderOutcome> {
      const trace: ProviderTrace = {
        model: null,
        searchQuery: question.searchQuery,
        searchMs: null,
        passageCount: 0,
      };

      // The verses help the search find passages on them, not on the same words elsewhere.
      const query =
        question.spans.length > 0
          ? `Quran ${question.spans.map(spanLabel).join(", ")}: ${question.searchQuery}`
          : question.searchQuery;
      const search = await athars.searchBoth(query, question.history);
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

      return answerFromPassages({ chat, question, passages, trace });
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
  trace,
  maxTokens = ANSWER_MAX_TOKENS,
}: {
  chat: ChatClient;
  question: ReaderQuestion;
  passages: RetrievedPassage[];
  trace: ProviderTrace;
  /** The reply's token limit, reasoning included. */
  maxTokens?: number;
}): Promise<ProviderOutcome> {
  const reply = await chat.complete({
    messages: buildAnswerMessages(question, passages),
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
  async read(): Promise<ReadQuestion> {
    return { ok: false, error: "unavailable" };
  },
  async answer() {
    return {
      kind: "unavailable",
      trace: { model: null, searchQuery: null, searchMs: null, passageCount: 0 },
    };
  },
};
