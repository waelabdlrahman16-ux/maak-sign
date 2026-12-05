-- Maak: 24-hour cache of visit plans (maak-agent v30), so a repeated plan (same goal, place, language) is instant.
-- key = SHA-256 of goal, place, lang and what shapes the answer (knowledge facts, prompt, vocabulary). body = the shaped plan.
-- No caller data. Service role only. Rows older than 2 days are pruned every night.

create table if not exists public.plan_cache (
  key text primary key check (char_length(key) = 64),
  body jsonb not null,
  created_at timestamptz not null default now()
);
comment on table public.plan_cache is 'Maak: cached visit plans per (goal, place, lang), read for 24 h. Service role only. Pruned after 2 days.';

alter table public.plan_cache enable row level security;
revoke all on public.plan_cache from anon, authenticated;

select cron.schedule(
  'maak-plan-cache-prune',
  '23 3 * * *',
  $$delete from public.plan_cache where created_at < now() - interval '2 days'$$
);
