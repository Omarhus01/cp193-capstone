import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The question log and its limits (supabase/migrations/20261208120000_question_log.sql), against
// a local Supabase only: skipped unless SUPABASE_DB_TEST=1 and the URL is local. It never runs
// against the hosted project. It empties question_log, so don't run it during an e2e run.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const enabled =
  process.env.SUPABASE_DB_TEST === "1" && /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// lib/data/question-log.ts takes the session client from lib/supabase/server; here it is the
// client of whichever reader the test is acting as.
let current: SupabaseClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => current }));
const { beginQuestion, finishQuestion, reportQuestion } = await import("./question-log");

const PASSWORD = "local-test-password-1";

describe.skipIf(!enabled)("the question log (local Supabase)", () => {
  let service: SupabaseClient;
  const userIds: string[] = [];

  /** A new confirmed reader, logged in. */
  async function reader(): Promise<{ id: string; client: SupabaseClient }> {
    const email = `question-log-${randomUUID()}@example.test`;
    const created = await service.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    expect(created.error).toBeNull();
    userIds.push(created.data.user!.id);
    const client = createClient(url, anonKey, noSession);
    const login = await client.auth.signInWithPassword({ email, password: PASSWORD });
    expect(login.error).toBeNull();
    return { id: created.data.user!.id, client };
  }

  const question = (cached = false) => ({
    span: "1:1-7",
    locale: "en" as const,
    question: "Placeholder question?",
    cached,
  });

  async function ask(client: SupabaseClient, cached = false) {
    current = client;
    return beginQuestion(question(cached));
  }

  beforeAll(() => {
    service = createClient(url, serviceRoleKey, noSession);
  });

  beforeEach(async () => {
    const { error } = await service.from("question_log").delete().gte("id", 0);
    expect(error).toBeNull();
  });

  afterAll(async () => {
    if (!service) return;
    for (const id of userIds) {
      await service.auth.admin.deleteUser(id);
    }
  });

  it("is hidden from readers and from anonymous visitors", async () => {
    const { client } = await reader();
    await ask(client);
    const anon = createClient(url, anonKey, noSession);
    for (const db of [anon, client]) {
      const read = await db.from("question_log").select("id");
      expect(read.error).not.toBeNull();
      const write = await db
        .from("question_log")
        .insert({ span: "1:1", locale: "en", question: "x" });
      expect(write.error).not.toBeNull();
    }
    const logged = await service.from("question_log").select("question, outcome");
    expect(logged.data).toEqual([{ question: "Placeholder question?", outcome: "pending" }]);
  });

  it("refuses an anonymous visitor", async () => {
    current = createClient(url, anonKey, noSession);
    expect(await beginQuestion(question())).toEqual({ status: "error" });
  });

  it("lets a reader ask three questions a minute, and logs the fourth as limited", async () => {
    const { client, id } = await reader();
    for (let i = 0; i < 3; i++) {
      expect((await ask(client)).status).toBe("ok");
    }
    expect(await ask(client)).toEqual({ status: "reader_limit" });
    // A cached answer counts for the reader too.
    expect(await ask(client, true)).toEqual({ status: "reader_limit" });
    const rows = await service
      .from("question_log")
      .select("outcome, reason")
      .eq("user_id", id)
      .order("id");
    expect(rows.data?.map((r) => r.outcome)).toEqual([
      "pending",
      "pending",
      "pending",
      "limited",
      "limited",
    ]);
    expect(rows.data?.[3].reason).toBe("reader");
  });

  it("keeps the whole site under the search's limit: nine searched questions a minute", async () => {
    for (let i = 0; i < 3; i++) {
      const { client } = await reader();
      for (let j = 0; j < 3; j++) {
        expect((await ask(client)).status).toBe("ok");
      }
    }
    const { client } = await reader();
    expect(await ask(client)).toEqual({ status: "busy" });
    // An answer from the cache makes no search, so it still goes through.
    expect((await ask(client, true)).status).toBe("ok");
  });

  it("records how the reader's own question ended, once", async () => {
    const { client } = await reader();
    const started = await ask(client);
    expect(started.status).toBe("ok");
    const id = started.status === "ok" ? started.id : -1;
    const end = {
      outcome: "declined" as const,
      reason: "uncited",
      model: "qwen/qwen3-32b",
      searchQuery: "Placeholder question?",
      searchMs: 1200,
      totalMs: 5300,
      passageCount: 8,
    };

    const other = await reader();
    current = other.client;
    expect(await finishQuestion(id, end)).toBe(false);

    current = client;
    expect(await finishQuestion(id, end)).toBe(true);
    expect(await finishQuestion(id, { ...end, outcome: "answered" })).toBe(false);

    const row = await service.from("question_log").select("*").eq("id", id).single();
    expect(row.data).toMatchObject({
      outcome: "declined",
      reason: "uncited",
      model: "qwen/qwen3-32b",
      search_ms: 1200,
      total_ms: 5300,
      passage_count: 8,
    });
  });

  it("saves a report only on the reader's own answered question, and readers can't read it", async () => {
    const { client } = await reader();
    const end = (outcome: "answered" | "declined") => ({
      outcome,
      reason: null,
      model: "google/gemini-3.8-flash",
      searchQuery: null,
      searchMs: 1000,
      totalMs: 4000,
      passageCount: 8,
    });
    const answered = await ask(client);
    const declined = await ask(client);
    const answeredId = answered.status === "ok" ? answered.id : -1;
    const declinedId = declined.status === "ok" ? declined.id : -1;
    expect(await finishQuestion(answeredId, end("answered"))).toBe(true);
    expect(await finishQuestion(declinedId, end("declined"))).toBe(true);

    const other = await reader();
    current = other.client;
    expect(await reportQuestion(answeredId, "[Placeholder note.]")).toBe(false);

    current = client;
    expect(await reportQuestion(declinedId, "[Placeholder note.]")).toBe(false);
    expect(await reportQuestion(answeredId, "x".repeat(1001))).toBe(false);
    expect(await reportQuestion(answeredId, "[Placeholder note.]")).toBe(true);

    const row = await service.from("question_log").select("*").eq("id", answeredId).single();
    expect(row.data).toMatchObject({ report: "[Placeholder note.]" });
    expect(row.data.reported_at).not.toBeNull();
    const untouched = await service.from("question_log").select("*").eq("id", declinedId).single();
    expect(untouched.data).toMatchObject({ report: null, reported_at: null });

    for (const db of [client, other.client]) {
      const read = await db.from("question_log").select("report");
      expect(read.error).not.toBeNull();
    }
  });

  it("refuses a report from an anonymous visitor", async () => {
    const anon = createClient(url, anonKey, noSession);
    const { error } = await anon.rpc("report_question", { p_id: 1, p_note: "[note]" });
    expect(error).not.toBeNull();
  });

  it("refuses an outcome that isn't one", async () => {
    const { client } = await reader();
    const started = await ask(client);
    const id = started.status === "ok" ? started.id : -1;
    const bad = await client.rpc("finish_question", {
      p_id: id,
      p_outcome: "limited",
      p_reason: null,
      p_model: null,
      p_search_query: null,
      p_search_ms: null,
      p_total_ms: 1,
      p_passage_count: 0,
    });
    expect(bad.error).not.toBeNull();
  });

  it("deletes a reader's questions with their account", async () => {
    const { client, id } = await reader();
    await ask(client);
    await service.auth.admin.deleteUser(id);
    const rows = await service.from("question_log").select("id").eq("user_id", id);
    expect(rows.data).toEqual([]);
  });
});
