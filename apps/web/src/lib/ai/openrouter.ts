import "server-only";
import { z } from "zod";

/**
 * The model that translates questions and writes answers: Gemini 3.8 Flash, through OpenRouter,
 * chosen by the owner from the model comparison (docs/evaluation/model-comparison.md, ADR 0031).
 * It can't turn reasoning off, so it reasons at low effort, and its replies get more tokens.
 */
export const ANSWER_MODEL = "google/gemini-3.8-flash";

const CHAT_TIMEOUT_MS = 45_000;

/** An "assistant" message is an earlier answer of the conversation, sent as background. */
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatRequest = {
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  /** When given, the reply must be JSON matching this schema (OpenRouter structured outputs). */
  jsonSchema?: { name: string; schema: Record<string, unknown> };
};

export type ChatResult =
  { ok: true; text: string; model: string } | { ok: false; error: "busy" | "unavailable" };

export type ChatClient = { complete(request: ChatRequest): Promise<ChatResult> };

const responseSchema = z.object({
  model: z.string().optional(),
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

type ChatOptions = {
  apiKey: string;
  url: string;
  fetch?: typeof fetch;
  model?: string;
  /**
   * "low" (the default) asks for low reasoning effort: Gemini 3.8 Flash can't turn reasoning off.
   * For the model comparison: "off" asks for none (Qwen 3 32B), and "unset" sends no reasoning
   * setting (a model with no thinking mode refuses "off").
   */
  reasoning?: "off" | "unset" | "low";
};

export function createChatClient({
  apiKey,
  url,
  fetch: fetchFn = fetch,
  model = ANSWER_MODEL,
  reasoning = "low",
}: ChatOptions): ChatClient {
  return {
    async complete({ messages, temperature, maxTokens, jsonSchema }) {
      let response: Response;
      try {
        response = await fetchFn(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            messages,
            temperature,
            max_tokens: maxTokens,
            ...(reasoning === "off" ? { reasoning: { enabled: false } } : {}),
            ...(reasoning === "low" ? { reasoning: { effort: "low" } } : {}),
            // Only providers that honour every parameter, so the JSON schema is enforced.
            provider: { require_parameters: true },
            ...(jsonSchema
              ? {
                  response_format: {
                    type: "json_schema",
                    json_schema: { name: jsonSchema.name, strict: true, schema: jsonSchema.schema },
                  },
                }
              : {}),
          }),
          signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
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
      const content = body.success ? body.data.choices[0].message.content : null;
      if (!body.success || content === null) {
        return { ok: false, error: "unavailable" };
      }
      return { ok: true, text: withoutThinking(content), model: body.data.model ?? model };
    },
  };
}

/** Drops a `<think>…</think>` block, in case a provider returns the model's reasoning inline. */
export function withoutThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}
