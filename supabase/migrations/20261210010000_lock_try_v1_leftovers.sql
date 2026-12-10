-- APPLIED 10 Dec 2026 ~02:58 Cairo (Wael OK). Close /try v1 leftovers that no page uses. Access only; no data deleted.
-- Reversible with GRANT.
revoke insert on table public.recordings from anon, authenticated;
revoke execute on function public.recordings_delete_session(text) from public, anon, authenticated;
revoke execute on function public.tryout_taken_slots() from public, anon, authenticated;
