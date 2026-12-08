import type { FullConfig } from "@playwright/test";
import { fixtureBundle } from "./fixtures/content";
import {
  assertLocalTestServer,
  clearQuestionLog,
  localSupabaseEnabled,
  restoreContent,
  seedContent,
} from "./local-supabase";

/**
 * With a local Supabase, seeds the fixture content once, before any test opens a page, and puts
 * content/ back after the run (ADR 0028).
 *
 * The site caches published content for a minute (ADR 0014). Seeded by a spec while other specs
 * already had pages open, the fixtures showed up late, and tests had to reload until they did.
 * Playwright starts the web server before this runs; its readiness check asks /health, which
 * reads no content, so nothing is cached before the fixtures are in.
 *
 * It also empties the question log, so the ask box's tests start under the site-wide limit.
 */
export default async function globalSetup(config: FullConfig) {
  if (!localSupabaseEnabled) {
    return;
  }
  await assertLocalTestServer(config.projects[0].use.baseURL);
  await seedContent(fixtureBundle());
  await clearQuestionLog();
  return () => restoreContent();
}
