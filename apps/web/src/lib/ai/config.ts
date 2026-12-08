import "server-only";

/**
 * Where the AI providers are and the keys to reach them (ADR 0030). This is the only file that
 * reads the keys, and nothing here logs them or puts them in an error (src/deploy.test.ts).
 */
export type AiConfig = {
  atharsKey: string | null;
  atharsUrl: string;
  openRouterKey: string | null;
  openRouterUrl: string;
};

export const ATHARS_URL = "https://api.athars.ai/gateway/sources";
export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

type ConfigValues = {
  atharsKey?: string;
  atharsUrl?: string;
  openRouterKey?: string;
  openRouterUrl?: string;
};

/**
 * The config from raw values. An address override is used only when it is on this machine (the
 * e2e tests' mock server), so a wrong value on Vercel can never send the keys anywhere else.
 */
export function aiConfigFrom(values: ConfigValues): AiConfig {
  return {
    atharsKey: values.atharsKey?.trim() || null,
    atharsUrl: localOverride(values.atharsUrl) ?? ATHARS_URL,
    openRouterKey: values.openRouterKey?.trim() || null,
    openRouterUrl: localOverride(values.openRouterUrl) ?? OPENROUTER_URL,
  };
}

/** The config from the server's environment, read when a question is asked. */
export function readAiConfig(): AiConfig {
  return aiConfigFrom({
    atharsKey: process.env.ATHARS_SOURCES_API_KEY,
    atharsUrl: process.env.ATHARS_API_URL,
    openRouterKey: process.env.OPENROUTER_API_KEY,
    openRouterUrl: process.env.OPENROUTER_API_URL,
  });
}

function localOverride(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return local && (url.protocol === "http:" || url.protocol === "https:") ? url.toString() : null;
  } catch {
    return null;
  }
}
