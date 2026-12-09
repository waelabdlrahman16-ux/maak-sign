-- Maak: one row per errand / act run of maak-agent (v35), for monitoring. WRITTEN 9 Dec 2026, NOT APPLIED.
-- Wael reviews and applies it. It goes after the pending 20261208120000 and 20261209090000.
-- No user text is stored: no goal, no staff words, no caller address. Only the task, the pack id, counts, tool names
-- with ok/failed, the status, the fallback reason, the time taken and token counts.
-- Service role only (RLS on, no policies, anon and authenticated revoked). Pruned after 30 days.

create table if not exists public.agent_runs (
  id uuid primary key,
  at timestamptz not null default now(),
  task text not null check (task in ('errand', 'act')),
  pack text check (pack is null or pack ~ '^[a-z_]{1,40}$'),
  steps smallint not null default 0 check (steps between 0 and 10),
  tools jsonb not null default '[]'::jsonb check (jsonb_typeof(tools) = 'array' and jsonb_array_length(tools) <= 12 and pg_column_size(tools) < 2000),
  status text check (status is null or status ~ '^[a-z_]{0,24}$'),
  fallback_reason text check (fallback_reason is null or fallback_reason ~ '^[a-z_]{1,24}$'),
  ms integer check (ms is null or ms between 0 and 600000),
  tokens_in integer check (tokens_in is null or tokens_in >= 0),
  tokens_out integer check (tokens_out is null or tokens_out >= 0)
);
comment on table public.agent_runs is 'Maak: one row per maak-agent errand/act run (no user text). Service role only. Pruned after 30 days.';
create index if not exists agent_runs_at_idx on public.agent_runs (at);

alter table public.agent_runs enable row level security;
revoke all on public.agent_runs from anon, authenticated;
grant select, insert on public.agent_runs to service_role;

select cron.schedule(
  'maak-agent-runs-prune',
  '33 3 * * *',
  $$delete from public.agent_runs where at < now() - interval '30 days'$$
);
