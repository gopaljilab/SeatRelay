create schema seatrelay_private;
revoke all on schema seatrelay_private from public;

create function seatrelay_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create table public.profiles (
  user_id text primary key default auth.uid() references auth."user"(id) on delete cascade,
  display_name text not null check (
    char_length(display_name) between 1 and 80
    and display_name = btrim(display_name)
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function seatrelay_private.set_updated_at();

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (user_id, display_name), update (display_name) on public.profiles to authenticated;

create policy profiles_read_self on public.profiles for select to authenticated
using (user_id = (select auth.uid()));

create policy profiles_create_self on public.profiles for insert to authenticated
with check (user_id = (select auth.uid()));

create policy profiles_update_self on public.profiles for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
