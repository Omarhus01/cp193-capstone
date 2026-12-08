import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalServer,
  assertLocalSupabaseUrl,
  isLocalUrl,
} from "../src/lib/supabase/local-guard";
import type { ContentBundle } from "../src/lib/services/content/load";
import { toSeedPlan } from "../src/lib/services/content/payload";
import { runSeed } from "../src/lib/services/content/seed-run";
import { validateContent } from "../src/lib/services/content/validate";

// Tests that need content run against a local Supabase (npx supabase start), because they replace
// its content with fixtures. They run only when E2E_LOCAL_SUPABASE=1, the Supabase URL is local,
// and the service role key is in the shell; the web server must use the same local URL and anon
// key (README, "Testing").
//
// Every helper here that writes data refuses to run unless the Supabase URL is local, and
// assertLocalTestServer() refuses an app server whose own Supabase isn't local. Test data never
// reaches the hosted project, even through an app server left running on the same port.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const localSupabaseEnabled =
  process.env.E2E_LOCAL_SUPABASE === "1" && isLocalUrl(url) && serviceRoleKey !== "";

/**
 * Before signing up or logging in through the app: refuses unless the app server runs on this
 * machine and its own Supabase is local (it asks the server's /health).
 */
export async function assertLocalTestServer(baseURL: string | undefined) {
  await assertLocalServer(baseURL, "write test data through the app");
}

export const LOCAL_SUPABASE_SKIP_REASON =
  "set E2E_LOCAL_SUPABASE=1 with a local NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY";

/** A service-role client, for the local Supabase only. */
function serviceClient(action: string): SupabaseClient {
  assertLocalSupabaseUrl(url, action);
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Validates `bundle` like the content test does, then seeds it. Throws on any problem. */
export async function seedContent(bundle: ContentBundle) {
  const problems = validateContent(bundle);
  if (problems.length > 0) {
    throw new Error(`Fixture content is invalid: ${JSON.stringify(problems, null, 2)}`);
  }
  const client = serviceClient("seed fixture content");
  const result = await runSeed(
    toSeedPlan(bundle),
    (fn, payload) => client.rpc(fn, { payload }),
    () => {},
  );
  if (!result.ok) {
    throw new Error(`Seeding failed at ${result.step} ${result.surah ?? ""}: ${result.message}`);
  }
}

/**
 * Puts the real content/ back with the seed script (load.ts reads content/ through import.meta,
 * which Playwright's compiled specs can't load).
 */
export function restoreContent() {
  assertLocalSupabaseUrl(url, "restore content/");
  execSync("npx tsx scripts/seed-content.mts", { stdio: "ignore", env: process.env });
}

/**
 * Empties the private question log, so runs close together don't reach the site-wide limit on
 * questions (supabase/migrations/20261208120000_question_log.sql).
 */
export async function clearQuestionLog() {
  const { error } = await serviceClient("clear the question log")
    .from("question_log")
    .delete()
    .gte("id", 0);
  if (error) {
    throw new Error(`Couldn't clear the question log: ${error.message}`);
  }
}

/** The start of the email of a reader created to test the limits: ageQuestionLog skips them. */
const LIMIT_READER = "e2e-limits-";

/**
 * Moves every question in the log back by a day and a minute, out of the limits' windows, so tests
 * asking many questions in parallel don't reach the site-wide limit of 9 a minute. Unlike
 * clearQuestionLog, the rows stay, so a test in another worker can still report on its answer.
 * The questions of readers made with createTestUser({ testsLimits: true }) stay where they are,
 * since their test counts on them.
 */
export async function ageQuestionLog() {
  const client = serviceClient("age the question log");
  const users = await client.auth.admin.listUsers({ perPage: 1000 });
  if (users.error) {
    throw new Error(`Couldn't list the test users: ${users.error.message}`);
  }
  const kept = new Set(
    users.data.users.filter((u) => u.email?.startsWith(LIMIT_READER)).map((u) => u.id),
  );
  const { data, error } = await client.from("question_log").select("id, user_id, created_at");
  if (error) {
    throw new Error(`Couldn't read the question log: ${error.message}`);
  }
  const DAY_AND_A_MINUTE = (24 * 60 + 1) * 60_000;
  const recent = (data ?? []).filter(
    (row) => !kept.has(row.user_id) && Date.now() - Date.parse(row.created_at) < DAY_AND_A_MINUTE,
  );
  await Promise.all(
    recent.map(async (row) => {
      const created_at = new Date(Date.parse(row.created_at) - DAY_AND_A_MINUTE).toISOString();
      const update = await client.from("question_log").update({ created_at }).eq("id", row.id);
      if (update.error) {
        throw new Error(`Couldn't age the question log: ${update.error.message}`);
      }
    }),
  );
}

export type TestUser = { id: string; email: string; password: string };

/**
 * A confirmed account for the tests, created through the admin API. `testsLimits` marks a reader
 * whose test counts on its questions staying recent (see ageQuestionLog).
 */
export async function createTestUser({ testsLimits = false } = {}): Promise<TestUser> {
  const email = `${testsLimits ? LIMIT_READER : "e2e-"}${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = "e2e-test-password";
  const { data, error } = await serviceClient("create a test user").auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) {
    throw new Error(`Couldn't create the test user: ${error?.message}`);
  }
  return { id: data.user.id, email, password };
}

/**
 * A new, unconfirmed account and the token hash its confirmation email would carry, as the Confirm
 * signup template sends it (docs/deploy.md, section 4).
 */
export async function createUnconfirmedUser(): Promise<{ user: TestUser; tokenHash: string }> {
  const email = `e2e-confirm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = "e2e-test-password";
  const { data, error } = await serviceClient("sign up a test user").auth.admin.generateLink({
    type: "signup",
    email,
    password,
  });
  if (error || !data.user) {
    throw new Error(`Couldn't sign up the test user: ${error?.message}`);
  }
  return {
    user: { id: data.user.id, email, password },
    tokenHash: data.properties.hashed_token,
  };
}

export async function deleteTestUser(user: TestUser) {
  await serviceClient("delete a test user").auth.admin.deleteUser(user.id);
}

/** The reports a reader sent on their answered questions, read with the service role. */
export async function questionReports(user: TestUser): Promise<string[]> {
  const { data, error } = await serviceClient("read the question log")
    .from("question_log")
    .select("report")
    .eq("user_id", user.id)
    .not("report", "is", null);
  if (error) {
    throw new Error(`Couldn't read the question log: ${error.message}`);
  }
  return data.map((row) => row.report as string);
}
