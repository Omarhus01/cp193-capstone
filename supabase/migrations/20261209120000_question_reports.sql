-- Reports on generated answers (#81, ADR 0031). Under each answer to a reader's own question, the
-- reader can report a problem with a short note. The note is saved on that answer's row of the
-- private question log, for the owner to read.
--
-- Readers never see reports, their own or anyone else's: question_log keeps no policies and no
-- grants for anon or authenticated, and the function below only writes, on the caller's own
-- answered rows. A later report on the same answer replaces the earlier one.
--
-- Nothing on main uses the columns or the function, so this migration can be pushed before the
-- code that uses them is merged.

alter table public.question_log
  add column report text check (char_length(report) between 1 and 1000),
  add column reported_at timestamptz;

-- Saves a reader's note on one of their own answered questions. Returns false when the row isn't
-- theirs or wasn't answered.
create function public.report_question(p_id bigint, p_note text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'report_question: not logged in' using errcode = '42501';
  end if;
  update public.question_log
  set report = p_note,
      reported_at = now()
  where id = p_id and user_id = auth.uid() and outcome = 'answered';
  return found;
end;
$$;

revoke execute on function public.report_question(bigint, text) from public, anon;
grant execute on function public.report_question(bigint, text) to authenticated;
