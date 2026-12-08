-- Readers' own questions (#81, ADR 0031): a private log of each question, for the Sprint 2 report
-- and the model comparison, which also holds the limits on how often questions can be asked.
--
-- The Athars search allows 20 requests a minute for the whole site, and every question that isn't
-- answered from the cache makes two of them. So:
--   - a reader may ask 3 questions a minute and 30 a day;
--   - the whole site may send 9 questions a minute to the search (18 requests).
-- Questions refused by a limit are logged too, but don't count toward the limits.
--
-- Readers never see the log. Like the *_review tables it has no policies and no grants for anon or
-- authenticated; the two functions below are the only way in, and they act on the caller's own
-- rows. The limits are written here, not passed in, so a reader calling the functions directly
-- can't raise them. Rows are deleted with the reader's account.
--
-- Nothing on main uses the table or the functions, so this migration can be pushed before the
-- code that uses them is merged.

create table public.question_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The verses the question is about, "1:1-7", and the page language.
  span text not null check (char_length(span) <= 20),
  locale text not null check (locale in ('en', 'ko')),
  question text not null check (char_length(question) <= 1000),
  -- Answered from the cache: no search was made.
  cached boolean not null default false,
  outcome text not null default 'pending'
    check (outcome in ('pending', 'answered', 'declined', 'limited', 'unavailable')),
  -- Why it was declined or limited (uncited, quranMismatch, reader, everyone…).
  reason text check (char_length(reason) <= 50),
  model text check (char_length(model) <= 100),
  -- The English sent to the search, when the question was translated.
  search_query text check (char_length(search_query) <= 2000),
  search_ms integer check (search_ms >= 0),
  total_ms integer check (total_ms >= 0),
  passage_count smallint check (passage_count >= 0)
);

create index question_log_reader on public.question_log (user_id, created_at);
create index question_log_searched on public.question_log (created_at) where not cached;

alter table public.question_log enable row level security;
revoke all on public.question_log from anon, authenticated;

-- Starts a question: checks the limits and logs it. Returns {"status": "ok", "id": …}, or
-- {"status": "reader_limit"} / {"status": "busy"} after logging it as limited.
create function public.begin_question(
  p_span text,
  p_locale text,
  p_question text,
  p_cached boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  reader uuid := auth.uid();
  limited_by text;
  new_id bigint;
begin
  if reader is null then
    raise exception 'begin_question: not logged in' using errcode = '42501';
  end if;

  -- One question at a time, so two at once can't both pass the counts below.
  perform pg_advisory_xact_lock(hashtext('public.question_log'));

  if (
    select count(*) from public.question_log
    where user_id = reader and outcome <> 'limited' and created_at > now() - interval '1 minute'
  ) >= 3 or (
    select count(*) from public.question_log
    where user_id = reader and outcome <> 'limited' and created_at > now() - interval '1 day'
  ) >= 30 then
    limited_by := 'reader';
  elsif not p_cached and (
    select count(*) from public.question_log
    where not cached and outcome <> 'limited' and created_at > now() - interval '1 minute'
  ) >= 9 then
    limited_by := 'everyone';
  end if;

  insert into public.question_log (user_id, span, locale, question, cached, outcome, reason)
  values (
    reader,
    p_span,
    p_locale,
    p_question,
    p_cached,
    case when limited_by is null then 'pending' else 'limited' end,
    limited_by
  )
  returning id into new_id;

  if limited_by = 'reader' then
    return jsonb_build_object('status', 'reader_limit');
  elsif limited_by = 'everyone' then
    return jsonb_build_object('status', 'busy');
  end if;
  return jsonb_build_object('status', 'ok', 'id', new_id);
end;
$$;

-- Records how a started question ended. Only the caller's own question, and only once.
create function public.finish_question(
  p_id bigint,
  p_outcome text,
  p_reason text,
  p_model text,
  p_search_query text,
  p_search_ms integer,
  p_total_ms integer,
  p_passage_count integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'finish_question: not logged in' using errcode = '42501';
  end if;
  if p_outcome not in ('answered', 'declined', 'unavailable') then
    raise exception 'finish_question: % is not an outcome', p_outcome;
  end if;
  update public.question_log
  set outcome = p_outcome,
      reason = p_reason,
      model = p_model,
      search_query = p_search_query,
      search_ms = p_search_ms,
      total_ms = p_total_ms,
      passage_count = p_passage_count
  where id = p_id and user_id = auth.uid() and outcome = 'pending';
  return found;
end;
$$;

revoke execute on function public.begin_question(text, text, text, boolean) from public, anon;
revoke execute on function public.finish_question(bigint, text, text, text, text, integer, integer, integer)
  from public, anon;
grant execute on function public.begin_question(text, text, text, boolean) to authenticated;
grant execute on function public.finish_question(bigint, text, text, text, text, integer, integer, integer)
  to authenticated;
