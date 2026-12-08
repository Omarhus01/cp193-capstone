import { describe, expect, it } from "vitest";
import { widenSpan } from "./span";

describe("widenSpan", () => {
  it("covers every verse asked about in the surah", () => {
    expect(widenSpan("2:1-5", "2:6-20")).toBe("2:1-20");
    expect(widenSpan("2:6-20", "2:1-5")).toBe("2:1-20");
    expect(widenSpan("2:1-5", "2:3")).toBe("2:1-5");
    expect(widenSpan("1:7", "1:7")).toBe("1:7");
  });

  it("refuses another surah or a span that isn't one", () => {
    expect(widenSpan("2:1-5", "3:1")).toBeNull();
    expect(widenSpan("x", "2:1")).toBeNull();
  });
});
