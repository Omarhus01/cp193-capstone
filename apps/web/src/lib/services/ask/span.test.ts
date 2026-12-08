import { describe, expect, it } from "vitest";
import { parseSpan, spanKey, spanVerses } from "./span";

describe("parseSpan", () => {
  it("reads a range or a single verse", () => {
    expect(parseSpan("1:1-7")).toEqual({ surah: 1, from: 1, to: 7 });
    expect(parseSpan(" 2:255 ")).toEqual({ surah: 2, from: 255, to: 255 });
  });

  it("refuses anything else", () => {
    for (const value of ["", "1", "1:7-1", "0:1", "115:1", "1:0", "1:1-80", "1:1–7", "a:b"]) {
      expect(parseSpan(value)).toBeNull();
    }
  });
});

describe("spanKey and spanVerses", () => {
  it("write the span back and list its verses", () => {
    expect(spanKey({ surah: 1, from: 6, to: 7 })).toBe("1:6-7");
    expect(spanKey({ surah: 1, from: 6, to: 6 })).toBe("1:6");
    expect(spanVerses({ surah: 1, from: 6, to: 7 })).toEqual([
      { surah: 1, ayah: 6 },
      { surah: 1, ayah: 7 },
    ]);
  });
});
