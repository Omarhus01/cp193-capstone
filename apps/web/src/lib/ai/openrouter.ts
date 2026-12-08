import "server-only";
import { z } from "zod";

/** The model that translates questions and writes answers: Qwen 3 32B, through OpenRouter. */
export const ANSWER_MODEL = "qwen/qwen3-32b";

const CHAT_TIMEOUT_MS = 45_000;

export type ChatMessage = { role: "system" | "user"; content: string };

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
   * "off" (the default) asks for no reasoning. For the model comparison: "unset" sends no reasoning
   * setting (a model with no thinking mode refuses "off"), and "low" asks for low effort (models
   * that can't turn reasoning off).
   */
  reasoning?: "off" | "unset" | "low";
};

export function createChatClient({
  apiKey,
  url,
  fetch: fetchFn = fetch,
  model = ANSWER_MODEL,
  reasoning = "off",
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
            // Qwen 3 thinks aloud by default; an answer needs no visible reasoning, only time.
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
