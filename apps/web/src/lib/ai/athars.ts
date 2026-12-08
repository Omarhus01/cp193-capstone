import "server-only";
import { z } from "zod";
import type { HistoryTurn, RetrievedPassage } from "@/lib/domain/qa";

/**
 * The Shamela categories whose passages an answer may use: tafsir and the Quran sciences, hadith
 * collections, their commentaries and their sourcing, grammar, and dictionaries (ADR 0031).
 * Fiqh, fatwas, creed, history and the rest are left out.
 */
export const KEPT_CATEGORIES: readonly string[] = [
  "التفسير",
  "علوم القرآن وأصول التفسير",
  "كتب السنة",
  "شروح الحديث",
  "التخريج والأطراف",
  "النحو والصرف",
  "الغريب والمعاجم",
];

/** How many passages the model gets, at most. */
export const PASSAGES_KEPT = 8;

const SEARCH_TIMEOUT_MS = 20_000;

/** One result as Athars returns it. Fields the page doesn't use are ignored. */
const sourceSchema = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  book_id: z.number().int().nullish(),
  book_name: z.string(),
  author: z.string().nullish(),
  category: z.string().nullish(),
  part_title: z.string().nullish(),
  start_page_id: z.number().int().nullish(),
  page_num_range: z.array(z.number().int()).nullish(),
  text: z.string(),
});

const responseSchema = z.object({ sources: z.array(z.unknown()) });

export type SearchResult =
  { ok: true; passages: RetrievedPassage[] } | { ok: false; error: "busy" | "unavailable" };

export type BothSearches =
  | { ok: true; optimized: RetrievedPassage[]; plain: RetrievedPassage[]; ms: number }
  | { ok: false; error: "busy" | "unavailable"; ms: number };

export type AtharsClient = {
  /**
   * One search by meaning (`sparse: false`), with or without Athars' query optimizer. The
   * conversation's earlier turns go with an optimized search only: Athars ignores them without the
   * optimizer (ADR 0033).
   */
  search(query: string, optimize: boolean, history?: readonly HistoryTurn[]): Promise<SearchResult>;
  /**
   * The two searches at once. The optimizer finds tafsir passages close to the question; without
   * it, the search also finds the dictionary entries (ADR 0031). One failed search still leaves
   * the other's passages.
   */
  searchBoth(query: string, history?: readonly HistoryTurn[]): Promise<BothSearches>;
};

type AtharsOptions = { apiKey: string; url: string; fetch?: typeof fetch; now?: () => number };

export function createAtharsClient({
  apiKey,
  url,
  fetch: fetchFn = fetch,
  now = Date.now,
}: AtharsOptions): AtharsClient {
  async function search(
    query: string,
    optimize: boolean,
    history: readonly HistoryTurn[] = [],
  ): Promise<SearchResult> {
    const chatHistory = optimize && history.length > 0 ? { chat_history: history } : {};
    let response: Response;
    try {
      response = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        // Keyword search stays off: it returns passages unrelated to the question (ADR 0021).
        body: JSON.stringify({ query, sparse: false, optimize, ...chatHistory }),
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
    } catch {
      return { ok: false, error: "unavailable" };
    }
    if (response.status === 429) {
      return { ok: false, error: "busy" };
    }
    if (!response.ok) {
      return { ok: false, error: "unavailable" };
    }
    const body = responseSchema.safeParse(await response.json().catch(() => null));
    if (!body.success) {
      return { ok: false, error: "unavailable" };
    }
    return { ok: true, passages: body.data.sources.flatMap(toPassage) };
  }

  return {
    search,
    async searchBoth(query, history = []) {
      const started = now();
      const [optimized, plain] = await Promise.all([
        search(query, true, history),
        search(query, false),
      ]);
      const ms = now() - started;
      if (!optimized.ok && !plain.ok) {
        const busy = optimized.error === "busy" || plain.error === "busy";
        return { ok: false, error: busy ? "busy" : "unavailable", ms };
      }
      return {
        ok: true,
        optimized: optimized.ok ? optimized.passages : [],
        plain: plain.ok ? plain.passages : [],
        ms,
      };
    },
  };
}

/** A result in the page's terms, or nothing when it doesn't have the fields a citation needs. */
function toPassage(raw: unknown): RetrievedPassage[] {
  const parsed = sourceSchema.safeParse(raw);
  if (!parsed.success) {
    return [];
  }
  const s = parsed.data;
  const range = s.page_num_range;
  return [
    {
      id: s.id,
      bookId: s.book_id ?? null,
      bookName: s.book_name,
      author: s.author ?? "",
      category: s.category ?? "",
      partTitle: s.part_title ?? null,
      startPageId: s.start_page_id ?? null,
      pages: range && range.length === 2 ? [range[0], range[1]] : null,
      textAr: s.text,
    },
  ];
}

/**
 * The passages the model gets: only the kept categories, taken in turn from the two searches by
 * rank (their scores are on different scales), without repeats, at most `keep`.
 */
export function mergePassages(
  optimized: readonly RetrievedPassage[],
  plain: readonly RetrievedPassage[],
  { categories = KEPT_CATEGORIES, keep = PASSAGES_KEPT } = {},
): RetrievedPassage[] {
  const kept = (list: readonly RetrievedPassage[]) =>
    list.filter((p) => categories.includes(p.category));
  const lists = [kept(optimized), kept(plain)];
  const seen = new Set<string>();
  const merged: RetrievedPassage[] = [];
  for (
    let rank = 0;
    merged.length < keep && rank < Math.max(...lists.map((l) => l.length));
    rank++
  ) {
    for (const list of lists) {
      const passage = list[rank];
      if (passage && !seen.has(passage.id) && merged.length < keep) {
        seen.add(passage.id);
        merged.push(passage);
      }
    }
  }
  return merged;
}
