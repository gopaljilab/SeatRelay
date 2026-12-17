create table public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  category text not null check (category in ('meetup', 'workshop', 'hackathon', 'conference', 'community', 'other')),
  venue text not null check (char_length(btrim(venue)) between 1 and 140),
  city text not null check (char_length(btrim(city)) between 1 and 100),
  capacity integer not null check (capacity between 1 and 100000),
  timezone text not null check (char_length(timezone) between 1 and 100),
  starts_at timestamptz not null,
  registration_closes_at timestamptz not null,
  confirmation_deadline timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'canceled')),
  published_at timestamptz,
  canceled_at timestamptz,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_schedule_in_order check (
    isfinite(starts_at) and isfinite(registration_closes_at) and isfinite(confirmation_deadline)
    and registration_closes_at <= confirmation_deadline and confirmation_deadline < starts_at
  )
);

create index events_organization_starts_at_idx on public.events (organization_id, starts_at, id);
create index events_public_starts_at_idx on public.events (starts_at, id) where status = 'published';

-- This invoker reads the caller's own membership through the existing RLS policy.
create function seatrelay_private.can_manage_events(target_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select seatrelay_private.owns_organization(target_id) or exists (
    select 1 from public.organization_members as membership
    where membership.organization_id = target_id
      and membership.user_id = (select auth.uid())
      and membership.role = 'organizer'
  );
$$;

revoke all on function seatrelay_private.can_manage_events(uuid) from public, anon;
grant execute on function seatrelay_private.can_manage_events(uuid) to authenticated;

create function seatrelay_private.apply_event_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception using errcode = '23514', message = 'Use a named event time zone.';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception using errcode = '23514', message = 'New events must start as drafts.';
    end if;
    return new;
  end if;

  if old.status = 'canceled' or (old.status = 'published' and new.status = 'draft') then
    raise exception using errcode = '23514', message = 'This event state cannot be changed.';
  end if;

  if new.status = 'published' and (
    old.status = 'draft' or
    (new.starts_at, new.registration_closes_at, new.confirmation_deadline, new.timezone)
      is distinct from
    (old.starts_at, old.registration_closes_at, old.confirmation_deadline, old.timezone)
  ) and new.registration_closes_at <= pg_catalog.statement_timestamp() then
    raise exception using errcode = '23514', message = 'Registration must close in the future.';
  end if;

  if new.status = 'published' and old.status = 'draft' then
    new.published_at = pg_catalog.statement_timestamp();
  elsif new.status = 'canceled' then
    new.canceled_at = pg_catalog.statement_timestamp();
  end if;

  new.revision = old.revision + 1;
  new.updated_at = pg_catalog.statement_timestamp();
  return new;
end;
$$;

revoke all on function seatrelay_private.apply_event_rules() from public, anon;
create trigger events_apply_rules
before insert or update on public.events
for each row execute function seatrelay_private.apply_event_rules();

alter table public.events enable row level security;
revoke all on public.events from public, anon, authenticated;

grant select (
  id, title, description, category, venue, city, capacity, timezone,
  starts_at, registration_closes_at, confirmation_deadline, status
) on public.events to anon;
grant select on public.events to authenticated;
grant insert (
  organization_id, title, description, category, venue, city, capacity, timezone,
  starts_at, registration_closes_at, confirmation_deadline
) on public.events to authenticated;
grant update (
  title, description, category, venue, city, capacity, timezone,
  starts_at, registration_closes_at, confirmation_deadline, status
) on public.events to authenticated;

create policy events_read_public on public.events for select to anon
using (status = 'published');

create policy events_read_public_or_managed on public.events for select to authenticated
using (status = 'published' or seatrelay_private.can_manage_events(organization_id));

create policy events_create_drafts on public.events for insert to authenticated
with check (status = 'draft' and seatrelay_private.can_manage_events(organization_id));

create policy events_update_managed on public.events for update to authenticated
using (seatrelay_private.can_manage_events(organization_id))
with check (seatrelay_private.can_manage_events(organization_id));
