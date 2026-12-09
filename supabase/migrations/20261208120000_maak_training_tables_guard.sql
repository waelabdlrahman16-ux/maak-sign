-- Maak: guard the two public training tables against flooding, and let volunteers delete their own rows.
-- WRITTEN 8 Dec 2026, NOT APPLIED. Wael reviews and applies it (it touches tables the /try page writes to).
-- Before applying, check that no other migration on the branch also defines public.try_delete_session.
--
-- 1. Row size: a whole-row cap on top of the existing column caps (new rows only: NOT VALID keeps old rows).
-- 2. Rate limit: a BEFORE INSERT trigger counts takes per session and in total per Cairo day with the existing
--    public.rate_hit() counter. Over the limit the insert fails with "maak_rate_limit" (the page keeps the take
--    and can send it later).
--      sentence_takes: 150 per session per day, 2000 per day in total
--      recordings:     120 per session per day, 2000 per day in total
-- 3. Review flag: reviewed = false on every new row; training should use only reviewed sessions.
-- 4. Delete own rows: try_delete_session(p_session) and recordings_delete_session(p_session) delete every row of
--    that session code (the code the volunteer sees at the end). Optional p_client_id must also match when given.
--    Capped at 300 delete calls per day in total so codes can't be tried at scale.
-- 5. maak-case copies: a nightly job deletes copies older than 180 days (was only done when someone saved).

-- 1. whole-row size caps (bytes, as stored)
alter table public.sentence_takes
  add constraint sentence_takes_row_cap check (pg_column_size(frames) + pg_column_size(meta) < 400000) not valid;
alter table public.recordings
  add constraint recordings_row_cap check (pg_column_size(features) + pg_column_size(meta) < 60000) not valid;

-- 3. review flag
alter table public.sentence_takes add column if not exists reviewed boolean not null default false;
alter table public.recordings add column if not exists reviewed boolean not null default false;
comment on column public.sentence_takes.reviewed is 'Set true by Maak after a person checked the session. Train only on reviewed rows.';
comment on column public.recordings.reviewed is 'Set true by Maak after a person checked the session. Train only on reviewed rows.';

-- 2. insert rate limit (trigger runs as the table owner, so it may call rate_hit; anon still cannot)
create or replace function public.maak_training_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  per_session integer := case tg_table_name when 'sentence_takes' then 150 else 120 end;
  total integer := 2000;
  prefix text := case tg_table_name when 'sentence_takes' then 'take' else 'rec' end;
begin
  -- a volunteer can never mark their own rows as reviewed
  new.reviewed := false;
  if not public.rate_hit(prefix || ':s:' || left(new.session, 16), per_session) then
    raise exception 'maak_rate_limit' using errcode = 'P0001', hint = 'Too many takes for this session today.';
  end if;
  if not public.rate_hit(prefix || ':all', total) then
    raise exception 'maak_rate_limit' using errcode = 'P0001', hint = 'Too many takes today.';
  end if;
  return new;
end;
$$;
revoke execute on function public.maak_training_insert_guard() from public, anon, authenticated;

drop trigger if exists sentence_takes_guard on public.sentence_takes;
create trigger sentence_takes_guard before insert on public.sentence_takes
  for each row execute function public.maak_training_insert_guard();
drop trigger if exists recordings_guard on public.recordings;
create trigger recordings_guard before insert on public.recordings
  for each row execute function public.maak_training_insert_guard();

create index if not exists recordings_session_idx on public.recordings (session);

-- 4. delete own rows by session code
create or replace function public.try_delete_session(p_session text, p_client_id text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if p_session is null or p_session !~ '^[A-Z0-9]{6,12}$' then return 0; end if;
  if not public.rate_hit('take_del:all', 300) then
    raise exception 'maak_rate_limit' using errcode = 'P0001';
  end if;
  delete from public.sentence_takes
   where session = p_session and (p_client_id is null or client_id = p_client_id);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.try_delete_session(text, text) from public;
grant execute on function public.try_delete_session(text, text) to anon, authenticated;

create or replace function public.recordings_delete_session(p_session text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if p_session is null or char_length(p_session) not between 4 and 16 then return 0; end if;
  if not public.rate_hit('rec_del:all', 300) then
    raise exception 'maak_rate_limit' using errcode = 'P0001';
  end if;
  delete from public.recordings where session = p_session;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.recordings_delete_session(text) from public;
grant execute on function public.recordings_delete_session(text) to anon, authenticated;

-- 5. nightly prune of locked case copies older than 180 days (03:33 UTC)
select cron.schedule(
  'maak-case-prune',
  '33 3 * * *',
  $$delete from public.case_backups where updated_at < now() - interval '180 days'$$
);
