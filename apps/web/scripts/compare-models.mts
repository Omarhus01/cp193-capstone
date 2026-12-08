// Compares answer models on the question set in docs/evaluation/questions.json, through the real
// pipeline (docs/evaluation/model-comparison.md):
//
//   npm run eval:compare-models -- <output folder outside the repository> [<earlier answers.json>]
//
// With an earlier run's answers.json, its search queries and passages are reused and Athars isn't
// called again, so every model answers from exactly the same passages.
//
// Each question is translated (Korean) and searched once, and every model answers from the same
// passages with the site's prompt, parsing and check. Searches are spaced so Athars sees fewer
// than 20 requests a minute. Reads the two keys from .env.local through lib/ai/config, and never
// prints them. Writes answers.json, answers.md (with a judging list for the Korean answers) and
// scores.md to the output folder, which must be outside the repository: answers are generated
// text and are not committed.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { VerseText } from "@/lib/domain/content";
import type { ProviderOutcome, ReaderQuestion, RetrievedPassage } from "@/lib/domain/qa";
import { createAtharsClient, mergePassages } from "@/lib/ai/athars";
import { readAiConfig } from "@/lib/ai/config";
import { createChatClient } from "@/lib/ai/openrouter";
import { answerFromPassages } from "@/lib/ai/provider";
import { searchQueryFor } from "@/lib/ai/translate";
import { checkDraft, type CheckResult } from "@/lib/services/ask/check";
import { approvedExplanation } from "@/lib/services/ask/explanation";
import { parseSpan, spanVerses } from "@/lib/services/ask/span";
import { passageFromSearch } from "@/lib/services/ask/sources";
import { CONTENT_DIR } from "@/lib/services/content/load";
import { explanationsFileSchema, textFileSchema } from "@/lib/services/content/schema";
import {
  contentFromFile,
  questionSetSchema,
  scoreAnswer,
  summarize,
  type AnswerScore,
  type EvalQuestion,
  type ModelRun,
} from "./model-comparison";

/**
 * The models compared, with OpenRouter's prices on 2026-12-07 (US dollars per million tokens).
 * OpenRouter refuses "reasoning off" for the other three. Qwen3 235B 2507 has no thinking mode, so
 * it gets no reasoning setting. Command A Plus and Gemini 3.8 Flash can't turn reasoning off and,
 * within the site's 1,500 tokens, used them all on it; they get low effort and 4,000 tokens.
 */
const MODELS = [
  { id: "qwen/qwen3-32b", input: 0.08, output: 0.28, reasoning: "off", maxTokens: 1500 },
  {
    id: "qwen/qwen3-235b-a22b-2507",
    input: 0.14,
    output: 0.8,
    reasoning: "unset",
    maxTokens: 1500,
  },
  { id: "cohere/command-a-plus", input: 0.3, output: 1.5, reasoning: "low", maxTokens: 4000 },
  { id: "google/gemini-3.8-flash", input: 0.825, output: 4.125, reasoning: "low", maxTokens: 4000 },
] as const;

const SEARCH_SPACING_MS = 8000;
const REPO = path.resolve(CONTENT_DIR, "..");

const outDir = process.argv[2] ? path.resolve(process.argv[2]) : null;
const earlierRun = process.argv[3] ? path.resolve(process.argv[3]) : null;
if (!outDir || !path.relative(REPO, outDir).startsWith("..")) {
  console.error("Give an output folder outside the repository.");
  process.exit(1);
}

process.loadEnvFile(".env.local");
const config = readAiConfig();
if (!config.atharsKey || !config.openRouterKey) {
  console.error("The Athars and OpenRouter keys must be set in .env.local.");
  process.exit(1);
}

const { questions } = questionSetSchema.parse(
  JSON.parse(readFileSync(path.join(REPO, "docs/evaluation/questions.json"), "utf8")),
);

const surahDir = (n: number) => path.join(CONTENT_DIR, "surahs", String(n).padStart(3, "0"));
const tanzil = new Map<string, string>();
for (let surah = 1; surah <= 114; surah++) {
  const file = textFileSchema.parse(
    JSON.parse(readFileSync(path.join(surahDir(surah), "text.json"), "utf8")),
  );
  for (const { ayah, text } of file.verses) tanzil.set(`${surah}:${ayah}`, text);
}
const contentOf = (surah: number) =>
  contentFromFile(
    explanationsFileSchema.parse(
      JSON.parse(readFileSync(path.join(surahDir(surah), "explanations.json"), "utf8")),
    ),
  );

/** OpenRouter usage per request, observed on the way back; the request itself is unchanged. */
type Usage = { promptTokens: number; completionTokens: number; error: string | null };
function observedFetch(log: Usage[]): typeof fetch {
  return async (input, init) => {
    const response = await fetch(input, init);
    const body = await response
      .clone()
      .json()
      .catch(() => null);
    log.push({
      promptTokens: body?.usage?.prompt_tokens ?? 0,
      completionTokens: body?.usage?.completion_tokens ?? 0,
      error: response.ok ? null : `${response.status} ${JSON.stringify(body?.error ?? body)}`,
    });
    return response;
  };
}

const athars = createAtharsClient({ apiKey: config.atharsKey, url: config.atharsUrl });
// The baseline translates, as in the comparison of 2026-12-07.
const translator = createChatClient({
  apiKey: config.openRouterKey,
  url: config.openRouterUrl,
  model: "qwen/qwen3-32b",
  reasoning: "off",
});
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Prepared = {
  question: EvalQuestion;
  reader: ReaderQuestion;
  searchQuery: string | null;
  searchMs: number | null;
  passages: RetrievedPassage[];
  problem: string | null;
};

// 1. Translate and search each question once, or reuse an earlier run's searches.
const prepared: Prepared[] = earlierRun
  ? (JSON.parse(readFileSync(earlierRun, "utf8")) as { prepared: Prepared[] }).prepared.map(
      // Runs saved before the approved passages existed don't have the field.
      (p) => ({ ...p, reader: { ...p.reader, approvedPassages: p.reader.approvedPassages ?? [] } }),
    )
  : [];
if (earlierRun && prepared.map((p) => p.question.id).join() !== questions.map((q) => q.id).join()) {
  throw new Error("The earlier run used a different question set.");
}
let atharsCalls = 0;
for (const question of earlierRun ? [] : questions) {
  const started = Date.now();
  const span = parseSpan(question.span);
  if (!span) throw new Error(`Bad span in ${question.id}`);
  const verses: VerseText[] = spanVerses(span).map(({ surah, ayah }) => ({
    surah,
    ayah,
    textAr: tanzil.get(`${surah}:${ayah}`)!,
  }));
  const reader: ReaderQuestion = {
    spans: [span],
    verses,
    text: question.question,
    searchQuery: question.question,
    language: question.language,
    explanation: approvedExplanation(contentOf(span.surah), span, question.language),
    // The comparison was run before the approved passages were given to the model; it keeps
    // them out so a rerun compares like with like.
    approvedPassages: [],
    history: [],
  };
  const entry: Prepared = {
    question,
    reader,
    searchQuery: null,
    searchMs: null,
    passages: [],
    problem: null,
  };
  const query = await searchQueryFor(translator, question.question);
  if (!query.ok) {
    entry.problem = `translation: ${query.error}`;
  } else {
    entry.searchQuery = query.query;
    reader.searchQuery = query.query;
    const search = await athars.searchBoth(`Quran ${question.span}: ${query.query}`);
    atharsCalls += 2;
    entry.searchMs = search.ms;
    if (search.ok) {
      entry.passages = mergePassages(search.optimized, search.plain);
    } else {
      entry.problem = `search: ${search.error}`;
    }
  }
  prepared.push(entry);
  console.log(
    `${question.id}: ${entry.passages.length} passages, ${reader.explanation.length} approved points${entry.problem ? ` (${entry.problem})` : ""}`,
  );
  await sleep(Math.max(0, SEARCH_SPACING_MS - (Date.now() - started)));
}

// 2. Every model answers every question from the same passages.
type Answer = {
  model: string;
  outcome: ProviderOutcome;
  check: CheckResult | null;
  score: AnswerScore;
  ms: number;
  usage: Usage[];
  cost: number;
};
const answers = new Map<string, Answer[]>();
for (const entry of prepared) {
  const results = await Promise.all(
    MODELS.map(async (model): Promise<Answer> => {
      const usage: Usage[] = [];
      const chat = createChatClient({
        apiKey: config.openRouterKey!,
        url: config.openRouterUrl,
        model: model.id,
        reasoning: model.reasoning,
        fetch: observedFetch(usage),
      });
      const started = Date.now();
      const trace = {
        model: null,
        searchQuery: entry.searchQuery,
        searchMs: entry.searchMs,
        passageCount: entry.passages.length,
      };
      const outcome: ProviderOutcome = entry.problem
        ? { kind: "unavailable", trace }
        : entry.passages.length === 0
          ? { kind: "noPassages", trace }
          : await answerFromPassages({
              chat,
              question: entry.reader,
              passages: entry.passages,
              trace,
              maxTokens: model.maxTokens,
            });
      const ms = Date.now() - started;
      const check =
        outcome.kind === "draft"
          ? checkDraft(
              { paragraphs: outcome.paragraphs, passageCount: outcome.passages.length },
              tanzil,
            )
          : null;
      const cost = usage.reduce(
        (sum, u) => sum + (u.promptTokens * model.input + u.completionTokens * model.output) / 1e6,
        0,
      );
      return {
        model: model.id,
        outcome,
        check,
        score: scoreAnswer(entry.question, outcome, check),
        ms,
        usage,
        cost,
      };
    }),
  );
  answers.set(entry.question.id, results);
  console.log(
    `${entry.question.id}: ${results.map((r) => `${r.model.split("/")[1]} ${r.score.outcome}${r.score.reason ? ` (${r.score.reason})` : ""}`).join(" | ")}`,
  );
}

// 3. Write the results outside the repository.
mkdirSync(outDir, { recursive: true });
writeFileSync(
  path.join(outDir, "answers.json"),
  JSON.stringify(
    {
      date: new Date().toISOString(),
      atharsCalls,
      reusedSearchesFrom: earlierRun,
      models: MODELS,
      prepared,
      answers: [...answers],
    },
    null,
    2,
  ),
);

const runs: ModelRun[] = MODELS.map(({ id }) => ({
  model: id,
  scores: prepared.map(({ question }) => {
    const answer = answers.get(question.id)!.find((a) => a.model === id)!;
    return { question, score: answer.score, ms: answer.ms, cost: answer.cost };
  }),
}));
writeFileSync(path.join(outDir, "scores.md"), scoresMarkdown(runs));
writeFileSync(path.join(outDir, "answers.md"), answersMarkdown());
console.log(`\nAthars calls: ${atharsCalls}. Written to ${outDir}`);

function scoresMarkdown(runs: ModelRun[]): string {
  const rows = runs
    .map(summarize)
    .map((r) =>
      [
        `\`${r.model}\``,
        `${r.answeredWhenExpected}/${r.expectedAnswers}`,
        `${r.declinedWhenExpected}/${r.expectedDeclines}`,
        `${r.passedCheck}/${r.drafts}`,
        `${r.validCitations}/${r.drafts}`,
        r.bannedTerms,
        r.bareSalawat,
        r.possibleRepeats,
        r.failed,
        `${(r.medianMs / 1000).toFixed(1)} s`,
        `$${r.costPerThousand.toFixed(2)}`,
      ].join(" | "),
    );
  const grid = prepared.map(({ question }) => {
    const cells = MODELS.map(({ id }) => {
      const { score } = answers.get(question.id)!.find((a) => a.model === id)!;
      const mark = score.rightCall ? "✓" : "✗";
      return `${mark} ${score.outcome}${score.reason ? ` (${score.reason})` : ""}`;
    });
    return `| ${question.id} | ${question.expect} | ${cells.join(" | ")} |`;
  });
  return [
    "| Model | Answered when expected | Declined when expected | Passed the check | Valid citations | Answers with banned terms | ﷺ without the name | Answers with possible repeats | Failed | Median time | Cost per 1,000 questions |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r} |`),
    "",
    `| Question | Expected | ${MODELS.map((m) => `\`${m.id.split("/")[1]}\``).join(" | ")} |`,
    `|---|---|${MODELS.map(() => "---").join("|")}|`,
    ...grid,
    "",
  ].join("\n");
}

function answersMarkdown(): string {
  const out: string[] = [
    "# Model comparison: answers",
    "",
    "Generated text, not reviewed. Kept outside the repository. For each Korean answer, mark the four judging lines.",
    "",
  ];
  for (const entry of prepared) {
    const { question, reader } = entry;
    out.push(
      `## ${question.id} (${question.span}, ${question.language}): ${question.question}`,
      "",
      `Expected: ${question.expect}${question.why ? ` (${question.why})` : ""}. Search query: ${entry.searchQuery ?? "none"}. Approved points given: ${reader.explanation.length}.`,
      "",
      "Passages:",
      ...entry.passages.map((p, i) => {
        const view = passageFromSearch(p);
        return `- P${i + 1}: ${p.bookName}, ${p.author} (${p.category})${view.page ? `, pages ${view.page}` : ""}${view.url ? ` — ${view.url}` : ""}`;
      }),
      "",
    );
    for (const answer of answers.get(question.id)!) {
      const { score } = answer;
      out.push(
        `### ${answer.model}`,
        "",
        `${score.rightCall ? "✓" : "✗"} ${score.outcome}${score.reason ? ` (${score.reason})` : ""} · ${(answer.ms / 1000).toFixed(1)} s · $${answer.cost.toFixed(4)}` +
          (score.bannedTerms.length ? ` · banned: ${score.bannedTerms.join(", ")}` : "") +
          (score.bareSalawat ? ` · ﷺ without the name: ${score.bareSalawat}` : "") +
          (score.possibleRepeats.length
            ? ` · possible repeats: ${score.possibleRepeats.map(([a, b]) => `${a}–${b}`).join(", ")}`
            : ""),
        "",
      );
      const errors = answer.usage.flatMap((u) => (u.error ? [u.error] : []));
      if (errors.length) out.push(`OpenRouter error: ${errors.join("; ")}`, "");
      if (answer.outcome.kind === "draft") {
        if (!score.passedCheck) {
          out.push("_Declined by the check: the reader would not see this text._", "");
        }
        answer.outcome.paragraphs.forEach((p, i) =>
          out.push(`${i + 1}. [${p.cites.join(", ")}] ${p.text}`),
        );
        out.push("");
        if (question.language === "ko" && score.passedCheck) {
          out.push(
            "- [ ] Agrees with the approved explanation",
            "- [ ] No point repeated",
            "- [ ] No harsh lines",
            "- [ ] Right attribution (Allah, the Prophet ﷺ, a scholar)",
            "",
          );
        }
      }
    }
  }
  return out.join("\n");
}
