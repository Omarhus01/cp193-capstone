import { describe, expect, it } from "vitest";
import { fakeFetch, recordedReply } from "./fixtures/recorded";
import { ANSWER_MODEL, createChatClient, withoutThinking } from "./openrouter";

const URL_ = "https://openrouter.test/api/v1/chat/completions";

const request = {
  messages: [{ role: "user" as const, content: "hello" }],
  temperature: 0.2,
  maxTokens: 100,
};

describe("the OpenRouter chat client", () => {
  it("asks Gemini 3.8 Flash with the key, low reasoning effort and strict providers", async () => {
    const { fetch, calls } = fakeFetch(() => recordedReply("hi"));
    await createChatClient({ apiKey: "test-key", url: URL_, fetch }).complete(request);
    expect(calls[0].url).toBe(URL_);
    expect(new Headers(calls[0].init.headers).get("Authorization")).toBe("Bearer test-key");
    expect(calls[0].body).toEqual({
      model: ANSWER_MODEL,
      messages: request.messages,
      temperature: 0.2,
      max_tokens: 100,
      reasoning: { effort: "low" },
      provider: { require_parameters: true },
    });
    expect(ANSWER_MODEL).toBe("google/gemini-3.8-flash");
  });

  it("sends no reasoning setting when asked, for models that refuse to turn it off", async () => {
    const { fetch, calls } = fakeFetch(() => recordedReply("hi"));
    await createChatClient({
      apiKey: "k",
      url: URL_,
      fetch,
      model: "other/model",
      reasoning: "unset",
    }).complete(request);
    expect(calls[0].body).not.toHaveProperty("reasoning");

    await createChatClient({ apiKey: "k", url: URL_, fetch, reasoning: "off" }).complete(request);
    expect(calls[1].body).toMatchObject({ reasoning: { enabled: false } });
    expect(calls[0].body).toMatchObject({
      model: "other/model",
      provider: { require_parameters: true },
    });
  });

  it("asks for JSON matching a schema when one is given", async () => {
    const { fetch, calls } = fakeFetch(() => recordedReply("{}"));
    const schema = { type: "object", properties: {} };
    await createChatClient({ apiKey: "k", url: URL_, fetch }).complete({
      ...request,
      jsonSchema: { name: "answer", schema },
    });
    expect((calls[0].body as Record<string, unknown>).response_format).toEqual({
      type: "json_schema",
      json_schema: { name: "answer", strict: true, schema },
    });
  });

  it("returns the reply and the model OpenRouter reports", async () => {
    const { fetch } = fakeFetch(() => recordedReply("the reply"));
    const result = await createChatClient({ apiKey: "k", url: URL_, fetch }).complete(request);
    expect(result).toEqual({ ok: true, text: "the reply", model: "qwen/qwen3-32b" });
  });

  it("reports the rate limit as busy", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 429 }));
    const result = await createChatClient({ apiKey: "k", url: URL_, fetch }).complete(request);
    expect(result).toEqual({ ok: false, error: "busy" });
  });

  it("reports errors, network failures, empty replies and odd bodies as unavailable", async () => {
    for (const respond of [
      () => new Response("{}", { status: 402 }),
      () => new Response("{}", { status: 500 }),
      () => {
        throw new TypeError("fetch failed");
      },
      () => recordedReply(null),
      () => ({ choices: [] }),
    ]) {
      const { fetch } = fakeFetch(respond);
      const result = await createChatClient({ apiKey: "k", url: URL_, fetch }).complete(request);
      expect(result).toEqual({ ok: false, error: "unavailable" });
    }
  });
});

describe("withoutThinking", () => {
  it("drops an inline reasoning block", () => {
    expect(withoutThinking("<think>\nhmm\n</think>\n\n{}")).toBe("{}");
    expect(withoutThinking("plain")).toBe("plain");
  });
});
