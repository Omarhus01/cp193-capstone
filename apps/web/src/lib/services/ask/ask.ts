import "server-only";
import type { Passage, SurahContent, VerseRef, VerseText } from "@/lib/domain/content";
import type {
  AnswerLanguage,
  ApprovedPassage,
  ApprovedPoint,
  HistoryTurn,
  ProviderOutcome,
  VerseSpan,
} from "@/lib/domain/qa";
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
import { loadSurahLinks } from "@/lib/services/surah-list";
import { createAnswerCache, cacheKey, normalizeQuestion, type AnswerCache } from "./cache";
import { checkDraft } from "./check";
import {
  approvedExplanation,
  approvedPassages,
  citedPassageIds,
  explainedSpanOf,
} from "./explanation";
import { answerLanguageOf } from "./language";
import { quotedVerseKeys } from "./quran-quote";
import { answerParagraphs } from "./sources";
import { parseSpan, spanKey, spanVerses } from "./span";
import { QUESTION_MAX, QUESTION_MIN, type AskResult, type AskTarget } from "./types";
import { linkedVerses, withVerseLinks } from "./verse-links";
import {
  MAX_NAMED,
  checkedVerses,
  findVerseRefs,
  uniqueSpans,
  type SurahNames,
} from "./verse-refs";

export type { AskResult, AskTarget } from "./types";

export type AskInput = {
  /** A section of a surah page ("2:1-5"), or a general question from the Chat page. */
  target: AskTarget;
  /** The page's language: logged, and checked; the answer's language is the question's. */
  locale: string;
  question: string;
  /** The conversation's last turns, oldest first; empty for its first question. */
  history: HistoryTurn[];
};

type CachedAnswer = {
  result: Extract<AskResult, { kind: "answered" | "declined" }>;
  end: Omit<QuestionEnd, "totalMs">;
};

export type AskDependencies = {
  userId: () => Promise<string | null>;
  provider: () => RetrievalProvider;
  verseTexts: (refs: readonly VerseRef[]) => Promise<VerseText[]>;
  /** The surah's published content, for the approved explanation of the verses asked about. */
  surahContent: (surah: number) => Promise<SurahContent | null>;
  /** The published passages with these ids: those the approved explanation cites. */
  passages: (ids: readonly string[]) => Promise<Passage[]>;
  /** The surahs' names, to find verses a question names ("al-Baqara 5"). */
  surahNames: () => Promise<SurahNames[]>;
  begin: (start: QuestionStart) => Promise<StartResult>;
  finish: (id: number, end: QuestionEnd) => Promise<boolean>;
  cache: AnswerCache<CachedAnswer>;
  now: () => number;
};

/**
 * The one engine for readers' own questions (ADR 0031, 0033), from a surah page's section or from
 * the Chat page: the cache (first questions only), the limits and the log, the read step, the
 * verses and their approved explanation, the provider's draft, then the check. The answer is in
 * the question's language.
 */
export function createAsk(deps: AskDependencies) {
  return async function ask(input: AskInput): Promise<AskResult> {
    const started = deps.now();
    if (!(await deps.userId())) {
      return { kind: "invalid", problem: "notLoggedIn" };
    }
    const question = normalizeQuestion(input.question);
    const section = input.target.kind === "section" ? parseSpan(input.target.span) : null;
    const locale = input.locale === "en" || input.locale === "ko" ? input.locale : null;
    if ((input.target.kind === "section" && !section) || !locale) {
      return { kind: "invalid", problem: "badRequest" };
    }
    if (question.length < QUESTION_MIN) {
      return { kind: "invalid", problem: "tooShort" };
    }
    if (question.length > QUESTION_MAX) {
      return { kind: "invalid", problem: "tooLong" };
    }
    const language = answerLanguageOf(question);
    const history = input.history;

    // A follow-up depends on the turns before it, so only a first question is cached.
    const key =
      history.length === 0
        ? cacheKey(section ? spanKey(section) : "general", language, question)
        : null;
    const cached = key ? deps.cache.get(key) : undefined;
    const start = await deps
      .begin({
        span: section ? spanKey(section) : "general",
        locale,
        question,
        cached: Boolean(cached),
      })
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
      return { ...cached.result, logId: start.id };
    }

    try {
      const provider = deps.provider();
      const read = await provider.read({ text: question, history });
      if (!read.ok) {
        await finish(unavailableEnd(read.error));
        return { kind: read.error === "busy" ? "limited" : "unavailable" };
      }

      const names = await deps.surahNames().catch(() => []);
      const named = uniqueSpans([
        ...findVerseRefs(question, names),
        ...checkedVerses(read.verses),
      ])
        .filter((span) => !section || !within(span, section))
        .slice(0, MAX_NAMED);
      const context = await verseContext(deps, section, named, language);
      if (!context) {
        await finish(unavailableEnd("noVerses"));
        return { kind: "invalid", problem: "badRequest" };
      }

      const outcome = await provider.answer({
        spans: context.spans,
        verses: context.verses,
        text: question,
        searchQuery: read.searchQuery,
        language,
        explanation: context.explanation,
        approvedPassages: context.approvedPassages,
        history,
      });
      const about = context.spans[0] ? spanKey(context.spans[0]) : null;
      const { result, end, cacheable } = await judge(
        outcome,
        context.verses,
        deps.verseTexts,
        start.id,
        about,
      );
      await finish(end);
      if (key && cacheable && (result.kind === "answered" || result.kind === "declined")) {
        deps.cache.set(key, { result, end });
      }
      return result;
    } catch {
      await finish(unavailableEnd("error"));
      return { kind: "unavailable" };
    }
  };
}

type VerseContext = {
  spans: VerseSpan[];
  verses: VerseText[];
  explanation: ApprovedPoint[];
  approvedPassages: ApprovedPassage[];
};

/**
 * The verses a question is about and what the model gets on them: the section in view, then the
 * verses the question names that the site has, with the published explanation of each one's
 * section and the passages it cites. Null when the section's verses can't be found.
 */
async function verseContext(
  deps: AskDependencies,
  section: VerseSpan | null,
  named: readonly VerseSpan[],
  language: AnswerLanguage,
): Promise<VerseContext | null> {
  const asked = section ? [section, ...named] : [...named];
  const surahs = [...new Set(asked.map((span) => span.surah))];
  const [verses, contents] = await Promise.all([
    deps.verseTexts(asked.flatMap(spanVerses)),
    // Without the explanation the answer is still made, as for a section that has none.
    Promise.all(surahs.map((surah) => deps.surahContent(surah).catch(() => null))),
  ]);
  const contentOf = new Map(surahs.map((surah, i) => [surah, contents[i]]));
  const has = (span: VerseSpan) =>
    verses.some((v) => v.surah === span.surah && v.ayah >= span.from && v.ayah <= span.to);
  if (section && !has(section)) {
    return null;
  }
  // A named verse the site doesn't have is left out: there is no text to give the model.
  const spans = asked.filter(has);

  // Each span's explanation: the section's own, or the explained section around a named verse.
  const explained = uniqueSpans(
    spans.flatMap((span, i) => {
      const content = contentOf.get(span.surah) ?? null;
      const own = section && i === 0 ? span : explainedSpanOf(content, span.surah, span.from);
      return own ? [own] : [];
    }),
  );
  const ids = [
    ...new Set(explained.flatMap((span) => citedPassageIds(contentOf.get(span.surah) ?? null, span))),
  ];
  // Without them the answer is still made, from the search's passages.
  const cited = ids.length > 0 ? await deps.passages(ids).catch(() => []) : [];
  const seen = new Set<string>();
  return {
    spans,
    verses,
    explanation: explained.flatMap((span) =>
      approvedExplanation(contentOf.get(span.surah) ?? null, span, language),
    ),
    approvedPassages: explained
      .flatMap((span) =>
        approvedPassages(contentOf.get(span.surah) ?? null, span, language, cited),
      )
      .filter(({ passage }) => (seen.has(passage.id) ? false : (seen.add(passage.id), true))),
  };
}

/** True when `inner` lies inside `outer`. */
function within(inner: VerseSpan, outer: VerseSpan): boolean {
  return inner.surah === outer.surah && inner.from >= outer.from && inner.to <= outer.to;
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
  about: string | null,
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
  const declined: AskResult = { kind: "declined", logId, about };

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
      return { result: declined, end: logged("declined", outcome.kind), cacheable: true };
    case "malformed":
      return { result: declined, end: logged("declined", "malformed"), cacheable: false };
    case "draft": {
      const tanzil = await tanzilFor(
        verses,
        quotedVerseKeys(outcome.paragraphs.map((p) => p.text)),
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
        return { result: declined, end: logged("declined", check.reason), cacheable: false };
      }
      // The verses the answer names link to their place on the site, when the site has them.
      const onSite = await tanzilFor(
        verses,
        linkedVerses(check.paragraphs).map(({ surah, ayah }) => `${surah}:${ayah}`),
        verseTexts,
      );
      return {
        result: {
          kind: "answered",
          paragraphs: withVerseLinks(
            answerParagraphs(check.paragraphs, outcome.approved, outcome.passages),
            new Set(onSite.keys()),
          ),
          logId,
          about,
        },
        end: logged("answered", null),
        cacheable: true,
      };
    }
  }
}

/** The Tanzil text of the verses asked about, and of these other verses ("2:255") the site has. */
async function tanzilFor(
  verses: readonly VerseText[],
  keys: readonly string[],
  verseTexts: AskDependencies["verseTexts"],
): Promise<Map<string, string>> {
  const tanzil = new Map(verses.map((v) => [`${v.surah}:${v.ayah}`, v.textAr]));
  const missing = keys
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

/** Every surah's names, as the surah list has them. */
async function surahNames(): Promise<SurahNames[]> {
  const links = await loadSurahLinks("en");
  return links.map(({ number, nameAr, nameEn, nameKo }) => ({
    number,
    names: [nameAr, nameEn, nameKo].filter((name): name is string => Boolean(name)),
  }));
}

const answerCache = createAnswerCache<CachedAnswer>();

/** Answers a reader's question with the real provider, the database and this server's cache. */
export const askQuestion = createAsk({
  userId: getActionUserId,
  provider: getRetrievalProvider,
  verseTexts: getVerseTexts,
  surahContent: getSurahContent,
  passages: getPassages,
  surahNames,
  begin: beginQuestion,
  finish: finishQuestion,
  cache: answerCache,
  now: Date.now,
});
