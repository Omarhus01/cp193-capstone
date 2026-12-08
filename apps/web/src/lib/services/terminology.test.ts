import { describe, expect, it } from "vitest";
import { findBannedTerms } from "./terminology";

describe("findBannedTerms", () => {
  it("flags 하나님 everywhere", () => {
    expect(findBannedTerms("하나님")).toEqual(["하나님"]);
  });

  it("flags 선지자 and allows 예언자, the project's word for prophet", () => {
    expect(findBannedTerms("선지자 무함마드")).toEqual(["선지자"]);
    expect(findBannedTerms("예언자 무함마드 ﷺ")).toEqual([]);
  });

  it('flags "God" used as a name', () => {
    expect(findBannedTerms("praise be to God")).toEqual(["God"]);
  });

  it('allows lowercase "god", which translates إله', () => {
    expect(findBannedTerms("there is no god but Allah")).toEqual([]);
  });

  it('allows "Lord", which translates رب', () => {
    expect(findBannedTerms("He is the Lord of the Mighty Throne")).toEqual([]);
  });
});
