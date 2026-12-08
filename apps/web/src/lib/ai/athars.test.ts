import { describe, expect, it } from "vitest";
import type { RetrievedPassage } from "@/lib/domain/qa";
import { KEPT_CATEGORIES, PASSAGES_KEPT, createAtharsClient, mergePassages } from "./athars";
import { fakeFetch, recorded } from "./fixtures/recorded";

const URL_ = "https://athars.test/gateway/sources";

/** Answers with the recorded optimized or plain response, by the request's `optimize` flag. */
function recordedFetch(name: string) {
  return fakeFetch(({ body }) =>
    recorded(`athars-${name}-${(body as { optimize: boolean }).optimize ? "optimized" : "plain"}`),
  );
}

describe("the Athars search", () => {
  it("sends the question by meaning only, with the key in the header", async () => {
    const { fetch, calls } = recordedFetch("qawwam");
    const client = createAtharsClient({ apiKey: "test-key", url: URL_, fetch });
    await client.search("a question", true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(URL_);
    expect(calls[0].init.method).toBe("POST");
    expect(new Headers(calls[0].init.headers).get("X-API-Key")).toBe("test-key");
    expect(calls[0].body).toEqual({ query: "a question", sparse: false, optimize: true });
  });

  it("reads each result's book, author, category, volume, start page and printed pages", async () => {
    const { fetch } = recordedFetch("qawwam");
    const result = await createAtharsClient({ apiKey: "k", url: URL_, fetch }).search("q", false);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.passages).toHaveLength(15);
    expect(result.passages[0]).toEqual({
      id: "122170000817",
      bookId: 12217,
      bookName: "تفسير البغوي - إحياء التراث",
      author: "البغوي، أبو محمد",
      category: "التفسير",
      partTitle: "٣",
      startPageId: 1277,
      pages: [45, 46],
      textAr: "[Book text removed from the recorded response: passage 1.]",
    });
  });

  it("runs both searches at once and times them", async () => {
    const { fetch, calls } = recordedFetch("straight-path");
    let clock = 1000;
    const client = createAtharsClient({ apiKey: "k", url: URL_, fetch, now: () => (clock += 250) });
    const result = await client.searchBoth("q");
    expect(calls.map((c) => (c.body as { optimize: boolean }).optimize).sort()).toEqual([
      false,
      true,
    ]);
    expect(result).toMatchObject({ ok: true, ms: 250 });
    if (!result.ok) return;
    expect(result.optimized).toHaveLength(15);
    expect(result.plain).toHaveLength(15);
  });

  it("reports the rate limit as busy", async () => {
    const { fetch } = fakeFetch(() => new Response("slow down", { status: 429 }));
    const client = createAtharsClient({ apiKey: "k", url: URL_, fetch });
    expect(await client.search("q", true)).toEqual({ ok: false, error: "busy" });
    expect(await client.searchBoth("q")).toMatchObject({ ok: false, error: "busy" });
  });

  it("reports a server error, a network failure or an unexpected body as unavailable", async () => {
    for (const respond of [
      () => new Response("oops", { status: 502 }),
      () => {
        throw new TypeError("fetch failed");
      },
      () => ({ unexpected: true }),
      () => new Response("not json", { status: 200 }),
    ]) {
      const { fetch } = fakeFetch(respond);
      const client = createAtharsClient({ apiKey: "k", url: URL_, fetch });
      expect(await client.search("q", true)).toEqual({ ok: false, error: "unavailable" });
    }
  });

  it("keeps the passages of one search when the other fails", async () => {
    const { fetch } = fakeFetch(({ body }) =>
      (body as { optimize: boolean }).optimize
        ? new Response("oops", { status: 500 })
        : recorded("athars-qawwam-plain"),
    );
    const result = await createAtharsClient({ apiKey: "k", url: URL_, fetch }).searchBoth("q");
    expect(result).toMatchObject({ ok: true, optimized: [] });
    if (result.ok) expect(result.plain).toHaveLength(15);
  });

  it("skips a result that lacks the fields a citation needs", async () => {
    const { fetch } = fakeFetch(() => ({
      sources: [
        { id: 1, text: "no book name" },
        { id: 2, book_name: "كتاب", text: "t" },
      ],
    }));
    const result = await createAtharsClient({ apiKey: "k", url: URL_, fetch }).search("q", true);
    expect(result.ok && result.passages.map((p) => p.id)).toEqual(["2"]);
  });
});

function passage(id: string, category = "التفسير"): RetrievedPassage {
  return {
    id,
    bookId: 1,
    bookName: "b",
    author: "a",
    category,
    partTitle: null,
    startPageId: 1,
    pages: [1, 1],
    textAr: "t",
  };
}

describe("mergePassages", () => {
  it("takes the two searches in turn by rank", () => {
    const merged = mergePassages([passage("o1"), passage("o2")], [passage("p1"), passage("p2")]);
    expect(merged.map((p) => p.id)).toEqual(["o1", "p1", "o2", "p2"]);
  });

  it("drops a passage both searches found", () => {
    const merged = mergePassages([passage("x"), passage("o2")], [passage("x"), passage("p2")]);
    expect(merged.map((p) => p.id)).toEqual(["x", "o2", "p2"]);
  });

  it("keeps only tafsir, hadith, grammar and dictionary categories", () => {
    const merged = mergePassages(
      [passage("fiqh", "الفقه الحنبلي"), passage("tafsir", "التفسير")],
      [passage("dict", "الغريب والمعاجم"), passage("fatwa", "الفتاوى")],
    );
    expect(merged.map((p) => p.id)).toEqual(["tafsir", "dict"]);
  });

  it("keeps at most eight", () => {
    const many = (prefix: string) => Array.from({ length: 10 }, (_, i) => passage(`${prefix}${i}`));
    expect(mergePassages(many("o"), many("p"))).toHaveLength(PASSAGES_KEPT);
  });

  it("on the recorded searches, keeps dictionary passages that only the plain search found", () => {
    const optimized = recorded<{ sources: unknown[] }>("athars-qawwam-optimized");
    const plain = recorded<{ sources: unknown[] }>("athars-qawwam-plain");
    const toPassages = (sources: unknown[]) =>
      (sources as { id: number; category: string }[]).map((s) => passage(String(s.id), s.category));
    const merged = mergePassages(toPassages(optimized.sources), toPassages(plain.sources));
    expect(merged).toHaveLength(PASSAGES_KEPT);
    expect(merged.every((p) => KEPT_CATEGORIES.includes(p.category))).toBe(true);
    expect(merged.some((p) => p.category === "الغريب والمعاجم")).toBe(true);
  });
});
