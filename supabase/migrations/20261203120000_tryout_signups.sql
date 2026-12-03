-- Maak: deaf tester sign-ups from maaksign.com/try (applied 3 Dec 2026)
create table public.tryout_signups (
  id bigint generated always as identity primary key,
  slot_start timestamptz not null unique,
  name text not null check (char_length(name) between 1 and 60),
  whatsapp text not null check (whatsapp ~ '^\+?[0-9]{10,15}$'),
  created_at timestamptz not null default now(),
  check (slot_start >= '2026-12-08 08:00:00+00' and slot_start < '2026-12-14 20:00:00+00'
         and extract(minute from slot_start) in (0,30))
);
alter table public.tryout_signups add constraint tryout_hours check (
  extract(hour from (slot_start at time zone 'Africa/Cairo')) between 10 and 21);
alter table public.tryout_signups enable row level security;
create policy "public can book a slot" on public.tryout_signups for insert to anon with check (true);
revoke all on public.tryout_signups from anon, authenticated;
grant insert (slot_start, name, whatsapp) on public.tryout_signups to anon;
create or replace function public.tryout_taken_slots()
returns setof timestamptz language sql stable security definer set search_path = public as
$$ select slot_start from public.tryout_signups $$;
revoke all on function public.tryout_taken_slots() from public;
grant execute on function public.tryout_taken_slots() to anon;
