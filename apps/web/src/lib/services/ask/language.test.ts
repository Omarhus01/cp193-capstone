import { describe, expect, it } from "vitest";
import { answerLanguageOf } from "./language";

describe("answerLanguageOf", () => {
  it("answers a question with Hangul in Korean", () => {
    expect(answerLanguageOf("이 구절은 무슨 뜻인가요?")).toBe("ko");
    expect(answerLanguageOf("What does qawwam mean? 뜻")).toBe("ko");
    expect(answerLanguageOf("ㅎㅎ")).toBe("ko");
  });

  it("answers any other question in English", () => {
    expect(answerLanguageOf("What does qawwam mean?")).toBe("en");
    expect(answerLanguageOf("ما معنى قوامون؟")).toBe("en");
    expect(answerLanguageOf("2:255?")).toBe("en");
  });
});
