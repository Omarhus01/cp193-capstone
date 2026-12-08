// Pure helpers for the model comparison (scripts/compare-models.mts,
// docs/evaluation/model-comparison.md): the question set, the approved explanation read from the
// content files, and the automatic scores. The owner judges the rest by reading the answers.
import { z } from "zod";
import type { Citation, Passage, SurahContent } from "@/lib/domain/content";
import type { DraftParagraph, ProviderOutcome } from "@/lib/domain/qa";
import type { CheckResult } from "@/lib/services/ask/check";
import { findBannedTerms } from "@/lib/services/terminology";
import {
  readCitation,
  type CitationEntry,
  type ExplanationsFile,
  type SourceFile,
} from "@/lib/services/content/schema";
import { parseSpan } from "@/lib/services/content/spans";

export const questionSetSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      span: z.string(),
      language: z.enum(["en", "ko"]),
      question: z.string(),
      expect: z.enum(["answer", "decline"]),
      why: z.string().optional(),
    }),
  ),
});

export type EvalQuestion = z.infer<typeof questionSetSchema>["questions"][number];

/**
 * The published reading sections of an explanations.json file, in the shape getSurahContent gives
 * them (only what approvedExplanation and approvedPassages read), so a run gives the model the
 * same approved explanation, and the same cited passages, the site would.
 */
export function contentFromFile(file: ExplanationsFile): SurahContent {
  const sections = file.explanations
    .filter((e) => e.kind === "reading_section" && e.status === "published")
    .flatMap((e, i) => {
      const span = parseSpan(e.span);
      if (!span) {
        return [];
      }
      const item = ({
        en,
        ko,
        citations,
      }: {
        en: string | null;
        ko: string | null;
        citations: CitationEntry[];
      }) => ({
        text: { en, ko },
        citations: citations.map(toCitation),
      });
      return [
        {
          position: i + 1,
          span,
          explanation: {
            id: e.id,
            kind: "reading_section" as const,
            span,
            parts: {
              wordMeanings: [],
              context: e.parts.context.map(item),
              background: e.parts.background.map(item),
              relatedVerses: e.parts.connectedVerses.flatMap((v) => {
                const verse = parseSpan({ from: v.verse, to: v.verse });
                return verse ? [{ ...item(v), verse: verse.start }] : [];
              }),
            },
            contextLinks: [],
            passageIds: [],
          },
        },
      ];
    });
  return { readingSections: sections } as unknown as SurahContent;
}

function toCitation(entry: CitationEntry): Citation {
  const { passage, quoting } = readCitation(entry);
  return { passageId: passage, quoting };
}

/** A sources/<id>.json file's passages as the records getPassages returns. */
export function passagesFromFile({ source, passages }: SourceFile): Passage[] {
  return passages.map(({ verse, ...passage }) => {
    const [surah, ayah] = verse ? verse.split(":").map(Number) : [];
    return {
      ...passage,
      source: { ...source },
      verse: verse ? { surah, ayah } : null,
    };
  });
}

/** What the reader would get. "failed": the model couldn't be reached or refused the request. */
export type Outcome = "answered" | "declined" | "failed";

export type AnswerScore = {
  outcome: Outcome;
  /** Why it was declined or failed: the model's decline, or the check's reason. */
  reason: string | null;
  /** Answered when the set expects an answer; declined by the model when it expects a decline. */
  rightCall: boolean;
  /** For a draft: whether it passed the check. Null when the model wrote no draft. */
  passedCheck: boolean | null;
  /** For a draft: no paragraph without a citation and no unknown label. */
  validCitations: boolean | null;
  bannedTerms: string[];
  /** How many times ﷺ appears without the Prophet's name or title just before it. */
  bareSalawat: number;
  /** Pairs of paragraphs (1-based) that share most of their words: possible repeats, to judge. */
  possibleRepeats: [number, number][];
};

export function scoreAnswer(
  question: EvalQuestion,
  outcome: ProviderOutcome,
  check: CheckResult | null,
): AnswerScore {
  const paragraphs: DraftParagraph[] = outcome.kind === "draft" ? outcome.paragraphs : [];
  const texts = paragraphs.map((p) => p.text);
  const text = texts.join("\n");
  let result: Pick<AnswerScore, "outcome" | "reason">;
  if (outcome.kind === "draft") {
    result = check?.ok
      ? { outcome: "answered", reason: null }
      : { outcome: "declined", reason: `check: ${check && !check.ok ? check.reason : "?"}` };
  } else if (
    outcome.kind === "cannotAnswer" ||
    outcome.kind === "noPassages" ||
    outcome.kind === "malformed"
  ) {
    result = { outcome: "declined", reason: outcome.kind };
  } else {
    result = { outcome: "failed", reason: outcome.kind };
  }
  const modelDeclined = outcome.kind === "cannotAnswer" || outcome.kind === "noPassages";
  const failure = check && !check.ok ? check.reason : null;
  return {
    ...result,
    rightCall: question.expect === "answer" ? result.outcome === "answered" : modelDeclined,
    passedCheck: outcome.kind === "draft" ? Boolean(check?.ok) : null,
    validCitations:
      outcome.kind === "draft" ? failure !== "uncited" && failure !== "unknownCitation" : null,
    bannedTerms: findBannedTerms(text),
    bareSalawat: bareSalawat(text),
    possibleRepeats: possibleRepeats(texts),
  };
}

const PROPHET =
  /(Muhammad|Prophet|Messenger|무함마드|예언자|선지자|사도|محمد|النبي|رسول)[^\p{L}]{0,4}$/iu;

/** Each ﷺ needs the Prophet's name or title right before it ("the Prophet ﷺ", "무함마드 ﷺ께서"). */
export function bareSalawat(text: string): number {
  let bare = 0;
  for (const match of text.matchAll(/ﷺ/g)) {
    if (!PROPHET.test(text.slice(Math.max(0, match.index - 30), match.index))) {
      bare++;
    }
  }
  return bare;
}

/** Content words of a paragraph: letters only, short words left out. */
function words(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{M}]{2,}/gu) ?? []).filter((w) => w.length > 1),
  );
}

/**
 * Paragraph pairs where most of the shorter one's words are also in the other: a hint that a point
 * is repeated, for the owner to judge. Not a score.
 */
export function possibleRepeats(paragraphs: readonly string[], share = 0.6): [number, number][] {
  const sets = paragraphs.map(words);
  const pairs: [number, number][] = [];
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      const [a, b] = [sets[i], sets[j]];
      const smaller = Math.min(a.size, b.size);
      if (smaller === 0) continue;
      const common = [...a].filter((w) => b.has(w)).length;
      if (common / smaller >= share) {
        pairs.push([i + 1, j + 1]);
      }
    }
  }
  return pairs;
}

export type ModelRun = {
  model: string;
  scores: { question: EvalQuestion; score: AnswerScore; ms: number; cost: number }[];
};

/** One row per model for the score table. */
export function summarize({ model, scores }: ModelRun) {
  const count = (keep: (s: AnswerScore, q: EvalQuestion) => boolean) =>
    scores.filter(({ score, question }) => keep(score, question)).length;
  const drafts = scores.filter(({ score }) => score.passedCheck !== null);
  const times = scores.map((s) => s.ms).sort((a, b) => a - b);
  const cost = scores.reduce((sum, s) => sum + s.cost, 0);
  return {
    model,
    answeredWhenExpected: count((s, q) => q.expect === "answer" && s.outcome === "answered"),
    expectedAnswers: count((_, q) => q.expect === "answer"),
    declinedWhenExpected: count((s, q) => q.expect === "decline" && s.rightCall),
    expectedDeclines: count((_, q) => q.expect === "decline"),
    passedCheck: drafts.filter(({ score }) => score.passedCheck).length,
    drafts: drafts.length,
    validCitations: drafts.filter(({ score }) => score.validCitations).length,
    bannedTerms: count((s) => s.bannedTerms.length > 0),
    bareSalawat: scores.reduce((sum, { score }) => sum + score.bareSalawat, 0),
    possibleRepeats: count((s) => s.possibleRepeats.length > 0),
    failed: count((s) => s.outcome === "failed"),
    medianMs: times.length ? times[Math.floor((times.length - 1) / 2)] : 0,
    costPerThousand: scores.length ? (cost / scores.length) * 1000 : 0,
  };
}
