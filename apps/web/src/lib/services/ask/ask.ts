import "server-only";
import type { Passage, SurahContent, VerseRef, VerseText } from "@/lib/domain/content";
import type { ProviderOutcome } from "@/lib/domain/qa";
import { getRetrievalProvider, type RetrievalProvider } from "@/lib/ai";
import { getActionUserId } from "@/lib/data/auth";
import { getPassages, getSurahContent, getVerseTexts } from "@/lib/data/content";
import {
  beginQuestion,
  finishQuestion,
  type QuestionEnd,
  type QuestionStart,
  type StartResult,
} from "@/lib/data/question-log";
import { createAnswerCache, cacheKey, normalizeQuestion, type AnswerCache } from "./cache";
import { checkDraft } from "./check";
import { approvedExplanation, approvedPassages, citedPassageIds } from "./explanation";
import { quotedVerseKeys } from "./quran-quote";
import { answerParagraphs } from "./sources";
import { parseSpan, spanKey, spanVerses } from "./span";
import { QUESTION_MAX, QUESTION_MIN, type AskResult } from "./types";

export type { AskResult } from "./types";

export type AskInput = { span: string; locale: string; question: string };

type CachedAnswer = {
  result: Extract<AskResult, { kind: "answered" | "declined" }>;
  end: Omit<QuestionEnd, "totalMs">;
};

export type AskDependencies = {
  userId: () => Promise<string | null>;
  provider: () => RetrievalProvider;
  verseTexts: (refs: readonly VerseRef[]) => Promise<VerseText[]>;
  /** The surah's published content, for the section's approved explanation. */
  surahContent: (surah: number) => Promise<SurahContent | null>;
  /** The published passages with these ids: those the approved explanation cites. */
  passages: (ids: readonly string[]) => Promise<Passage[]>;
  begin: (start: QuestionStart) => Promise<StartResult>;
  finish: (id: number, end: QuestionEnd) => Promise<boolean>;
  cache: AnswerCache<CachedAnswer>;
  now: () => number;
};

/**
 * Answers a logged-in reader's question about a span of verses, in the page's language:
 * the cache, then the limits and the log, then the provider's draft, then the check.
 */
export function createAsk(deps: AskDependencies) {
  return async function ask(input: AskInput): Promise<AskResult> {
    const started = deps.now();
    if (!(await deps.userId())) {
      return { kind: "invalid", problem: "notLoggedIn" };
    }
    const question = normalizeQuestion(input.question);
    const span = parseSpan(input.span);
    const language = input.locale === "en" || input.locale === "ko" ? input.locale : null;
    if (!span || !language) {
      return { kind: "invalid", problem: "badRequest" };
    }
    if (question.length < QUESTION_MIN) {
      return { kind: "invalid", problem: "tooShort" };
    }
    if (question.length > QUESTION_MAX) {
      return { kind: "invalid", problem: "tooLong" };
    }

    const key = cacheKey(spanKey(span), language, question);
    const cached = deps.cache.get(key);
    const start = await deps
      .begin({ span: spanKey(span), locale: language, question, cached: Boolean(cached) })
      .catch((): StartResult => ({ status: "error" }));
    if (start.status === "reader_limit" || start.status === "busy") {
      return { kind: "limited" };
    }
    if (start.status === "error") {
      // Without the log the limits can't be kept, so nothing is sent to the search.
      return { kind: "unavailable" };
    }

    const finish = (end: Omit<QuestionEnd, "totalMs">) =>
      deps.finish(start.id, { ...end, totalMs: deps.now() - started }).catch(() => false);

    if (cached) {
      await finish(cached.end);
      // The answer is reported on this question's own row.
      return cached.result.kind === "answered"
        ? { ...cached.result, logId: start.id }
        : cached.result;
    }

    try {
      const [verses, content] = await Promise.all([
        deps.verseTexts(spanVerses(span)),
        // Without the explanation the answer is still made, as for a section that has none.
        deps.surahContent(span.surah).catch(() => null),
      ]);
      if (verses.length === 0) {
        await finish(unavailableEnd("noVerses"));
        return { kind: "invalid", problem: "badRequest" };
      }
      const explanation = approvedExplanation(content, span, language);
      const ids = citedPassageIds(content, span);
      // Without them the answer is still made, from the search's passages.
      const cited = ids.length > 0 ? await deps.passages(ids).catch(() => []) : [];
      const outcome = await deps.provider().answer({
        span,
        verses,
        text: question,
        language,
        explanation,
        approvedPassages: approvedPassages(content, span, language, cited),
      });
      const { result, end, cacheable } = await judge(outcome, verses, deps.verseTexts, start.id);
      await finish(end);
      if (cacheable && (result.kind === "answered" || result.kind === "declined")) {
        deps.cache.set(key, { result, end });
      }
      return result;
    } catch {
      await finish(unavailableEnd("error"));
      return { kind: "unavailable" };
    }
  };
}

function unavailableEnd(reason: string): Omit<QuestionEnd, "totalMs"> {
  return {
    outcome: "unavailable",
    reason,
    model: null,
    searchQuery: null,
    searchMs: null,
    passageCount: 0,
  };
}

/** The reader's result for the provider's outcome, how to log it, and whether to cache it. */
async function judge(
  outcome: ProviderOutcome,
  verses: readonly VerseText[],
  verseTexts: AskDependencies["verseTexts"],
  logId: number,
): Promise<{ result: AskResult; end: Omit<QuestionEnd, "totalMs">; cacheable: boolean }> {
  const { model, searchQuery, searchMs, passageCount } = outcome.trace;
  const logged = (outcome: QuestionEnd["outcome"], reason: string | null) => ({
    outcome,
    reason,
    model,
    searchQuery,
    searchMs,
    passageCount,
  });

  switch (outcome.kind) {
    case "busy":
      return { result: { kind: "limited" }, end: logged("unavailable", "busy"), cacheable: false };
    case "unavailable":
      return {
        result: { kind: "unavailable" },
        end: logged("unavailable", "unavailable"),
        cacheable: false,
      };
    case "cannotAnswer":
    case "noPassages":
      // The same question would get the same decline: no need to search again.
      return {
        result: { kind: "declined" },
        end: logged("declined", outcome.kind),
        cacheable: true,
      };
    case "malformed":
      return {
        result: { kind: "declined" },
        end: logged("declined", "malformed"),
        cacheable: false,
      };
    case "draft": {
      const tanzil = await tanzilFor(
        verses,
        outcome.paragraphs.map((p) => p.text),
        verseTexts,
      );
      const check = checkDraft(
        {
          paragraphs: outcome.paragraphs,
          passageCount: outcome.approved.length + outcome.passages.length,
        },
        tanzil,
      );
      if (!check.ok) {
        // Another try may pass, so a declined draft isn't cached.
        return {
          result: { kind: "declined" },
          end: logged("declined", check.reason),
          cacheable: false,
        };
      }
      return {
        result: {
          kind: "answered",
          paragraphs: answerParagraphs(check.paragraphs, outcome.approved, outcome.passages),
          logId,
        },
        end: logged("answered", null),
        cacheable: true,
      };
    }
  }
}

/** The Tanzil text of the span and of any other verse the draft quotes. */
async function tanzilFor(
  verses: readonly VerseText[],
  texts: string[],
  verseTexts: AskDependencies["verseTexts"],
): Promise<Map<string, string>> {
  const tanzil = new Map(verses.map((v) => [`${v.surah}:${v.ayah}`, v.textAr]));
  const missing = quotedVerseKeys(texts)
    .filter((key) => !tanzil.has(key))
    .map((key) => {
      const [surah, ayah] = key.split(":").map(Number);
      return { surah, ayah };
    });
  if (missing.length > 0) {
    for (const v of await verseTexts(missing)) {
      tanzil.set(`${v.surah}:${v.ayah}`, v.textAr);
    }
  }
  return tanzil;
}

const answerCache = createAnswerCache<CachedAnswer>();

/** Answers a reader's question with the real provider, the database and this server's cache. */
export const askQuestion = createAsk({
  userId: getActionUserId,
  provider: getRetrievalProvider,
  verseTexts: getVerseTexts,
  surahContent: getSurahContent,
  passages: getPassages,
  begin: beginQuestion,
  finish: finishQuestion,
  cache: answerCache,
  now: Date.now,
});
