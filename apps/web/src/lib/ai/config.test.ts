import { describe, expect, it } from "vitest";
import { ATHARS_URL, OPENROUTER_URL, aiConfigFrom } from "./config";

describe("aiConfigFrom", () => {
  it("uses the real addresses and the keys given", () => {
    expect(aiConfigFrom({ atharsKey: "a-key", openRouterKey: " o-key " })).toEqual({
      atharsKey: "a-key",
      atharsUrl: ATHARS_URL,
      openRouterKey: "o-key",
      openRouterUrl: OPENROUTER_URL,
    });
  });

  it("treats a missing or blank key as no key", () => {
    const config = aiConfigFrom({ atharsKey: "  " });
    expect(config.atharsKey).toBeNull();
    expect(config.openRouterKey).toBeNull();
  });

  it("accepts an address override on this machine (the e2e mock server)", () => {
    const config = aiConfigFrom({
      atharsUrl: "http://127.0.0.1:3101/athars",
      openRouterUrl: "http://localhost:3101/openrouter",
    });
    expect(config.atharsUrl).toBe("http://127.0.0.1:3101/athars");
    expect(config.openRouterUrl).toBe("http://localhost:3101/openrouter");
  });

  it("ignores an override that points anywhere else, so the keys can't leave", () => {
    for (const url of [
      "https://example.com/athars",
      "http://10.0.0.1/x",
      "file:///etc",
      "nonsense",
    ]) {
      const config = aiConfigFrom({ atharsUrl: url, openRouterUrl: url });
      expect(config.atharsUrl).toBe(ATHARS_URL);
      expect(config.openRouterUrl).toBe(OPENROUTER_URL);
    }
  });
});
