-- Maak /try: delete your own recordings, with limits one person can't use up (gate 9 Dec, finding 11).
-- APPLIED 10 Dec 2026 ~02:50 Cairo on Wael's "run" (Supabase connection). Needs 20261208120000_maak_training_tables_guard.sql.
--
-- Before: try_delete_session(p_session) deleted every row of a session code for anyone who had the code (p_client_id
-- was optional), and every caller shared one cap of 300 calls a day, so one person could use it up and block
-- deletes for everyone.
-- Now: try_delete_own(p_session, p_key). p_key is the client_id of one take of that session; the /try page keeps it
-- on the phone that recorded (it is never shown). Limits:
--   * a call whose key matches no take counts against a shared cap of 300 a day, and against that session code's
--     own cap of 10 a day. A real volunteer's call always matches, so guessing can't block them;
--   * a matching call counts only against its own session code (10 a day).
-- Returns the number of takes deleted (0 when the session has none on the server), or -1 when the session has takes
-- but the key matches none of them (the page then says: give your code to the helper).
-- The code-only try_delete_session is removed. The page calls try_delete_own first and uses try_delete_session only
-- while this file is not applied (it answers 404 here, so the page sends the person to the helper).

create or replace function public.try_delete_own(p_session text, p_key text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if p_session is null or p_session !~ '^[A-Z0-9]{6,12}$' then return 0; end if;
  if p_key is null or p_key !~ '^[a-f0-9]{8,40}$'
     or not exists (select 1 from public.sentence_takes where session = p_session and client_id = p_key) then
    if not public.rate_hit('take_del:bad', 300) or not public.rate_hit('take_del:s:' || p_session, 10) then
      raise exception 'maak_rate_limit' using errcode = 'P0001';
    end if;
    return case when exists (select 1 from public.sentence_takes where session = p_session) then -1 else 0 end;
  end if;
  if not public.rate_hit('take_del:s:' || p_session, 10) then
    raise exception 'maak_rate_limit' using errcode = 'P0001';
  end if;
  delete from public.sentence_takes where session = p_session;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.try_delete_own(text, text) from public;
grant execute on function public.try_delete_own(text, text) to anon, authenticated;

drop function if exists public.try_delete_session(text, text);
