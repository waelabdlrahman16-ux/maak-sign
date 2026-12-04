-- Maak /try: "Delete this session" from My sessions.
-- The phone keeps the session code (8 random characters, about 1e12 possibilities) and sends it here.
-- The public key can only delete rows of the session whose code it knows; it still cannot read any rows.
create or replace function public.try_delete_session(p_session text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_session is null or p_session !~ '^[A-Z0-9]{8,12}$' then
    return 0;
  end if;
  delete from public.sentence_takes where session = p_session;
  get diagnostics n = row_count;
  return n;
end;
$$;

comment on function public.try_delete_session(text) is 'Maak /try: deletes every take of one session, given its code (kept on the volunteer''s phone).';
revoke all on function public.try_delete_session(text) from public;
grant execute on function public.try_delete_session(text) to anon;
