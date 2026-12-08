-- Saved conversations for readers' own questions (#87, ADR 0033). A reader asks from the surah
-- page's ask box (a conversation about one surah's verses) or from the Chat page (any question).
-- Each conversation and its messages are saved for that reader only, so a conversation reopens on
-- their next visit, on any device.
--
-- Access: a reader sees, adds and deletes only their own conversations and messages, and can rename
-- their own conversations. Messages are never edited. anon gets nothing. Rows are deleted with the
-- reader's account.
--
-- The private question log (question_log) stays as it is: it keeps the limits and the record of
-- every question. An answer's message points at its row there (log_id), so "Report a problem"
-- keeps working on a reopened answer. A reader never reads the log through this link.
--
-- Nothing on main uses these tables, so this migration can be pushed before the code that uses
-- them is merged.

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- section: asked from a surah page, about that surah's verses. general: asked on the Chat page.
  target text not null check (target in ('section', 'general')),
  surah smallint check (surah between 1 and 114),
  -- The verses the conversation's questions were about, "2:1-20" (section conversations only).
  span text check (char_length(span) <= 20),
  title text not null check (char_length(title) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((target = 'section') = (surah is not null and span is not null)),
  check (target = 'section' or (surah is null and span is null))
);

comment on table public.conversations is 'A reader''s saved conversations of their own questions. Private to the reader.';

create index conversations_reader on public.conversations (user_id, updated_at desc);
create index conversations_reader_surah on public.conversations (user_id, surah, updated_at desc)
  where target = 'section';

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  -- The question, or the answer's plain text (what later questions get as background).
  text text not null check (char_length(text) <= 20000),
  -- The verses this question was about, "2:1-5"; null for a general question.
  span text check (char_length(span) <= 20),
  -- The answer as shown: its paragraphs, with Quran quotes, verse links and source chips.
  sources jsonb,
  -- How the question ended (answers only): answered, or declined for lack of support.
  outcome text check (outcome in ('answered', 'declined')),
  log_id bigint references public.question_log (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((role = 'assistant') = (outcome is not null))
);

comment on table public.messages is 'The questions and answers of a reader''s saved conversations. Private to the reader.';

create index messages_conversation on public.messages (conversation_id, created_at, id);
create index messages_reader on public.messages (user_id);
create index messages_log on public.messages (log_id) where log_id is not null;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

revoke all on public.conversations from anon, authenticated;
revoke all on public.messages from anon, authenticated;
grant select, insert, delete on public.conversations to authenticated;
grant update (title, span, updated_at) on public.conversations to authenticated;
grant select, insert, delete on public.messages to authenticated;

create policy "Readers see their own conversations"
  on public.conversations for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Readers start their own conversations"
  on public.conversations for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Readers rename their own conversations"
  on public.conversations for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Readers delete their own conversations"
  on public.conversations for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Readers see their own messages"
  on public.messages for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Readers add messages to their own conversations"
  on public.messages for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

create policy "Readers delete their own messages"
  on public.messages for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- A new message moves its conversation to the top of the reader's list. Runs as the reader, so it
-- can only touch a conversation the policies above let them update.
create function public.touch_conversation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;

create trigger on_message_added
  after insert on public.messages
  for each row execute function public.touch_conversation();
