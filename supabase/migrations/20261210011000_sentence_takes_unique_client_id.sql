-- APPLIED 10 Dec 2026 ~03:04 Cairo (Wael OK, /try review finding 1). A take sent twice (lost reply, then a retry) is
-- refused (409) instead of stored twice; the page counts 409 as sent.
create unique index if not exists sentence_takes_client_id_key on public.sentence_takes (client_id);
