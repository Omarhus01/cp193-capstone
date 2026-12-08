import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Readers' saved conversations (supabase/migrations/20261210120000_conversations.sql), against a
// local Supabase only: skipped unless SUPABASE_DB_TEST=1 and the URL is local. It never runs
// against the hosted project. It only touches the readers it creates.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const enabled =
  process.env.SUPABASE_DB_TEST === "1" && /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// lib/data/conversations.ts takes the session client from lib/supabase/server; here it is the
// client of whichever reader the test is acting as.
let current: SupabaseClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => current }));
const data = await import("./conversations");
const { beginQuestion } = await import("./question-log");

const PASSWORD = "local-test-password-1";

const question = {
  role: "user" as const,
  text: "Placeholder question?",
  span: "1:1-7",
  sources: null,
  outcome: null,
  logId: null,
};
const answer = {
  role: "assistant" as const,
  text: "Placeholder answer.",
  span: "1:1-7",
  sources: { paragraphs: [] },
  outcome: "answered" as const,
  logId: null,
};

describe.skipIf(!enabled)("readers' saved conversations (local Supabase)", () => {
  let service: SupabaseClient;
  const userIds: string[] = [];

  /** A new confirmed reader, logged in. */
  async function reader(): Promise<{ id: string; client: SupabaseClient }> {
    const email = `conversations-${randomUUID()}@example.test`;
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

  /** A section conversation of `client`'s reader with one question and its answer. */
  async function conversationOf(client: SupabaseClient): Promise<string> {
    current = client;
    const id = await data.createConversation({
      target: "section",
      surah: 1,
      span: "1:1-7",
      title: "Placeholder question?",
    });
    expect(id).not.toBeNull();
    expect(await data.addMessages(id!, [question, answer])).toBe(true);
    return id!;
  }

  beforeAll(() => {
    service = createClient(url, serviceRoleKey, noSession);
  });

  afterAll(async () => {
    if (!service) return;
    for (const id of userIds) {
      await service.auth.admin.deleteUser(id);
    }
  });

  it("lets a reader start, list, reopen, rename and delete their own conversation", async () => {
    const { client } = await reader();
    const id = await conversationOf(client);
    expect((await data.listConversations()).map((c) => c.id)).toEqual([id]);
    expect(await data.latestSectionConversation(1)).toMatchObject({ id, target: "section" });
    expect(await data.latestSectionConversation(2)).toBeNull();
    expect((await data.getMessages(id)).map((m) => [m.role, m.text, m.outcome])).toEqual([
      ["user", "Placeholder question?", null],
      ["assistant", "Placeholder answer.", "answered"],
    ]);
    expect(await data.updateConversation(id, { title: "Renamed" })).toBe(true);
    expect((await data.getConversation(id))?.title).toBe("Renamed");
    expect(await data.deleteConversation(id)).toBe(true);
    expect(await data.getConversation(id)).toBeNull();
    const left = await service.from("messages").select("id").eq("conversation_id", id);
    expect(left.data).toEqual([]);
  });

  it("moves a conversation to the top of the list when a message is added", async () => {
    const { client } = await reader();
    const older = await conversationOf(client);
    const newer = await conversationOf(client);
    expect((await data.listConversations()).map((c) => c.id)).toEqual([newer, older]);
    await data.addMessages(older, [question]);
    expect((await data.listConversations()).map((c) => c.id)).toEqual([older, newer]);
  });

  it("never lets one reader read, add to, rename or delete another's conversation", async () => {
    const a = await reader();
    const b = await reader();
    const id = await conversationOf(a.client);

    current = b.client;
    expect(await data.listConversations()).toEqual([]);
    expect(await data.getConversation(id)).toBeNull();
    expect(await data.getMessages(id)).toEqual([]);
    expect(await data.latestSectionConversation(1)).toBeNull();
    expect(await data.addMessages(id, [question])).toBe(false);
    expect(await data.updateConversation(id, { title: "Taken" })).toBe(false);
    expect(await data.deleteConversation(id)).toBe(false);
    const deleted = await b.client.from("messages").delete().eq("conversation_id", id).select("id");
    expect(deleted.data ?? []).toEqual([]);
    // Nor by writing someone else's id into a row.
    const forged = await b.client.from("conversations").insert({
      user_id: a.id,
      target: "general",
      title: "Forged",
    });
    expect(forged.error).not.toBeNull();

    current = a.client;
    expect((await data.getConversation(id))?.title).toBe("Placeholder question?");
    expect(await data.getMessages(id)).toHaveLength(2);
  });

  it("refuses anonymous visitors", async () => {
    const { client } = await reader();
    const id = await conversationOf(client);
    const anon = createClient(url, anonKey, noSession);
    current = anon;
    expect(await data.listConversations()).toEqual([]);
    expect(await data.getMessages(id)).toEqual([]);
    expect(
      await data.createConversation({ target: "general", surah: null, span: null, title: "x" }),
    ).toBeNull();
  });

  it("keeps a conversation's target consistent with its surah and verses", async () => {
    const { client } = await reader();
    current = client;
    expect(
      await data.createConversation({ target: "general", surah: 1, span: "1:1", title: "x" }),
    ).toBeNull();
    expect(
      await data.createConversation({ target: "section", surah: null, span: null, title: "x" }),
    ).toBeNull();
  });

  it("deletes a reader's conversations and messages with their account", async () => {
    const { client, id: userId } = await reader();
    current = client;
    const start = await beginQuestion({
      span: "1:1-7",
      locale: "en",
      question: "Placeholder question?",
      cached: false,
    });
    expect(start.status).toBe("ok");
    const id = await conversationOf(client);
    if (start.status === "ok") {
      expect(await data.addMessages(id, [{ ...answer, logId: start.id }])).toBe(true);
    }
    await service.auth.admin.deleteUser(userId);
    userIds.splice(userIds.indexOf(userId), 1);
    const conversations = await service.from("conversations").select("id").eq("user_id", userId);
    const messages = await service.from("messages").select("id").eq("user_id", userId);
    expect(conversations.data).toEqual([]);
    expect(messages.data).toEqual([]);
  });
});
