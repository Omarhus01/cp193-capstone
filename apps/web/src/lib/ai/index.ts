import "server-only";
import { createAtharsClient } from "./athars";
import { readAiConfig } from "./config";
import { createChatClient } from "./openrouter";
import { createRetrievalProvider, unconfiguredProvider } from "./provider";
import type { RetrievalProvider } from "./retrieval";

export type { RetrievalProvider } from "./retrieval";
export { ANSWER_MODEL } from "./openrouter";

/**
 * The provider for questions a reader types (ADR 0030): Athars search and Gemini 3.8 Flash on OpenRouter.
 * The fixed questions and their answers are stored content and don't go through it
 * (lib/services/qa.ts, ADR 0018).
 */
export function getRetrievalProvider(): RetrievalProvider {
  const config = readAiConfig();
  if (!config.atharsKey || !config.openRouterKey) {
    return unconfiguredProvider;
  }
  return createRetrievalProvider({
    athars: createAtharsClient({ apiKey: config.atharsKey, url: config.atharsUrl }),
    chat: createChatClient({ apiKey: config.openRouterKey, url: config.openRouterUrl }),
  });
}
