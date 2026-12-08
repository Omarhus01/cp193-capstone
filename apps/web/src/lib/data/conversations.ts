import type { Conversation, NewMessage, SavedMessage } from "@/lib/domain/chat";
import { createClient } from "@/lib/supabase/server";

// A reader's saved conversations and their messages (ADR 0033,
// supabase/migrations/20261210120000_conversations.sql). Every call runs as the logged-in reader,
// and row level security lets them see, add, rename and delete only their own rows. Nothing here
// throws: a failure returns null, false or an empty list.

/** The most conversations the Chat page lists. */
const LIST_LIMIT = 200;

const CONVERSATION_COLUMNS = "id, target, surah, span, title, created_at, updated_at";
const MESSAGE_COLUMNS = "id, role, text, span, sources, outcome, log_id, created_at";

type ConversationRow = {
  id: string;
  target: Conversation["target"];
  surah: number | null;
  span: string | null;
  title: string;
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: number;
  role: SavedMessage["role"];
  text: string;
  span: string | null;
  sources: unknown;
  outcome: SavedMessage["outcome"];
  log_id: number | null;
  created_at: string;
};

function toConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    target: row.target,
    surah: row.surah,
    span: row.span,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toMessage(row: MessageRow): SavedMessage {
  return {
    id: row.id,
    role: row.role,
    text: row.text,
    span: row.span,
    sources: row.sources,
    outcome: row.outcome,
    logId: row.log_id,
    createdAt: row.created_at,
  };
}

/** Starts a conversation for the logged-in reader. Returns its id, or null when refused. */
export async function createConversation(start: {
  target: Conversation["target"];
  surah: number | null;
  span: string | null;
  title: string;
}): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .insert({ target: start.target, surah: start.surah, span: start.span, title: start.title })
    .select("id")
    .single();
  return error || !data ? null : (data.id as string);
}

/** The reader's conversations, the most recently used first. */
export async function listConversations(): Promise<Conversation[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .order("updated_at", { ascending: false })
    .limit(LIST_LIMIT);
  return error || !data ? [] : (data as ConversationRow[]).map(toConversation);
}

/** One of the reader's conversations, or null when it isn't theirs or doesn't exist. */
export async function getConversation(id: string): Promise<Conversation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  return error || !data ? null : toConversation(data as ConversationRow);
}

/** The reader's most recent conversation from this surah's page, or null. */
export async function latestSectionConversation(surah: number): Promise<Conversation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("target", "section")
    .eq("surah", surah)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return error || !data ? null : toConversation(data as ConversationRow);
}

/** A conversation's messages, oldest first; empty when it isn't the reader's. */
export async function getMessages(conversationId: string): Promise<SavedMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  return error || !data ? [] : (data as MessageRow[]).map(toMessage);
}

/** Adds messages to one of the reader's conversations, in order. False when refused. */
export async function addMessages(
  conversationId: string,
  messages: readonly NewMessage[],
): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("messages").insert(
    messages.map((m) => ({
      conversation_id: conversationId,
      role: m.role,
      text: m.text,
      span: m.span,
      sources: m.sources ?? null,
      outcome: m.outcome,
      log_id: m.logId,
    })),
  );
  return !error;
}

/** Renames one of the reader's conversations, or widens its verses. False when nothing changed. */
export async function updateConversation(
  id: string,
  change: { title?: string; span?: string },
): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .update(change)
    .eq("id", id)
    .select("id");
  return !error && (data?.length ?? 0) > 0;
}

/** Deletes one of the reader's conversations and its messages. False when nothing was deleted. */
export async function deleteConversation(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations").delete().eq("id", id).select("id");
  return !error && (data?.length ?? 0) > 0;
}
