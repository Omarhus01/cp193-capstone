import { describe, expect, it } from "vitest";
import { cacheKey, createAnswerCache, normalizeQuestion } from "./cache";

describe("the answer cache", () => {
  it("keeps an answer for a day", () => {
    let time = 0;
    const cache = createAnswerCache<string>({ ttlMs: 1000, now: () => time });
    cache.set("k", "answer");
    time = 999;
    expect(cache.get("k")).toBe("answer");
    time = 1000;
    expect(cache.get("k")).toBeUndefined();
  });

  it("drops the oldest entry when full", () => {
    const cache = createAnswerCache<number>({ max: 2 });
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("a", 3); // a is now the newest
    cache.set("c", 4);
    expect([cache.get("a"), cache.get("b"), cache.get("c")]).toEqual([3, undefined, 4]);
  });
});

describe("cacheKey", () => {
  it("treats spacing and case as the same question, but not another span or language", () => {
    const key = cacheKey("1:1-7", "en", "What  is\nthis? ");
    expect(cacheKey("1:1-7", "en", " what is THIS?")).toBe(key);
    expect(cacheKey("1:1-6", "en", "What is this?")).not.toBe(key);
    expect(cacheKey("1:1-7", "ko", "What is this?")).not.toBe(key);
  });

  it("normalizes the question for the log", () => {
    expect(normalizeQuestion("  What\n is  this? ")).toBe("What is this?");
  });
});
