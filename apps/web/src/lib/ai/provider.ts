import "server-only";
import type { ProviderOutcome, ProviderTrace, ReaderQuestion } from "@/lib/domain/qa";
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
      trace.passageCount = passages.length;
      if (passages.length === 0) {
        return { kind: "noPassages", trace };
      }

      const reply = await chat.complete({
        messages: buildAnswerMessages(question, passages, query.query),
        temperature: 0.2,
        maxTokens: 1500,
        jsonSchema: { name: "answer", schema: ANSWER_SCHEMA },
      });
      if (!reply.ok) {
        return { kind: reply.error, trace };
      }
      trace.model = reply.model;

      const parsed = parseReply(reply.text);
      if (parsed.kind !== "answer") {
        return { kind: parsed.kind, trace };
      }
      return { kind: "draft", paragraphs: parsed.paragraphs, passages, trace };
    },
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
