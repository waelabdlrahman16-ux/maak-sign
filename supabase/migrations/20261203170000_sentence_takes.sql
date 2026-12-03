-- Maak /try: whole signed sentences recorded by volunteers as hand + face points only (no video).
-- Insert-only for the public page; nobody can read them with the public key.
create table if not exists public.sentence_takes (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session text not null check (session ~ '^[A-Z0-9]{6,12}$'),
  sentence text not null check (sentence ~ '^s[0-9]{2}$'),
  take smallint not null check (take between 1 and 20),
  client_id text not null check (client_id ~ '^[a-f0-9]{8,40}$'),
  frames jsonb not null check (jsonb_typeof(frames) = 'array' and jsonb_array_length(frames) <= 200 and pg_column_size(frames) < 400000),
  meta jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) < 3000)
);
comment on table public.sentence_takes is 'Maak /try: volunteer sentence recordings as hand + face points only (no video). Insert-only for the public page.';
create index if not exists sentence_takes_session_idx on public.sentence_takes (session);
alter table public.sentence_takes enable row level security;
create policy "public page can insert" on public.sentence_takes for insert to anon with check (true);
revoke all on public.sentence_takes from anon, authenticated;
grant insert on public.sentence_takes to anon;
