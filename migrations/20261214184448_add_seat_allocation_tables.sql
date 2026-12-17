create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  attendee_id text not null references public.profiles(user_id) on delete restrict,
  status text not null check (status in ('confirmed', 'waitlisted', 'canceled', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, attendee_id),
  unique (event_id, id)
);
create index event_registrations_attendee_idx on public.event_registrations (attendee_id);
create index event_registrations_reserved_idx on public.event_registrations (event_id) where status = 'confirmed';

create table public.waitlist_entries (
  id bigint generated always as identity primary key,
  event_id uuid not null,
  registration_id uuid not null unique,
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'fulfilled', 'closed')),
  joined_at timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, registration_id) references public.event_registrations(event_id, id) on delete cascade
);
create index waitlist_entries_pending_idx on public.waitlist_entries (event_id, id) where status = 'waiting';

create table public.seat_offers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  waitlist_entry_id bigint not null unique,
  status text not null default 'active' check (status in ('active', 'accepted', 'declined', 'expired', 'revoked')),
  created_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > created_at),
  resolved_at timestamptz,
  check ((status = 'active') = (resolved_at is null)),
  unique (event_id, id),
  foreign key (event_id, waitlist_entry_id) references public.waitlist_entries(event_id, id) on delete cascade
);
create index seat_offers_event_active_idx on public.seat_offers (event_id, expires_at) where status = 'active';
create index seat_offers_due_idx on public.seat_offers (expires_at, event_id) where status = 'active';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  offer_id uuid not null unique,
  recipient_id text not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  foreign key (event_id, offer_id) references public.seat_offers(event_id, id) on delete cascade
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create table public.allocation_logs (
  id bigint generated always as identity primary key,
  event_id uuid not null,
  registration_id uuid not null,
  offer_id uuid,
  action text not null,
  actor_id text,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (event_id, registration_id) references public.event_registrations(event_id, id) on delete cascade
);
create index allocation_logs_event_idx on public.allocation_logs (event_id, id desc);
create index allocation_logs_registration_idx on public.allocation_logs (event_id, registration_id);

create function seatrelay_private.can_manage_seats(target_event uuid)
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = target_event
      and seatrelay_private.can_manage_events(e.organization_id)
  );
$$;
revoke all on function seatrelay_private.can_manage_seats(uuid) from public, anon;
grant execute on function seatrelay_private.can_manage_seats(uuid) to authenticated;

alter table public.event_registrations enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.seat_offers enable row level security;
alter table public.notifications enable row level security;
alter table public.allocation_logs enable row level security;

revoke all on public.event_registrations, public.waitlist_entries, public.seat_offers,
  public.notifications, public.allocation_logs from public, anon, authenticated;
grant select on public.event_registrations, public.waitlist_entries, public.seat_offers,
  public.notifications, public.allocation_logs to authenticated;

create policy registrations_read_own_or_managed on public.event_registrations
for select to authenticated
using (attendee_id = (select auth.uid()) or seatrelay_private.can_manage_seats(event_id));

create policy waitlist_entries_read_own_or_managed on public.waitlist_entries
for select to authenticated
using (exists (select 1 from public.event_registrations r where r.id = registration_id));

create policy seat_offers_read_own_or_managed on public.seat_offers
for select to authenticated
using (exists (select 1 from public.waitlist_entries w where w.id = waitlist_entry_id));

create policy notifications_read_recipient on public.notifications
for select to authenticated using (recipient_id = (select auth.uid()));

create policy allocation_logs_read_managed on public.allocation_logs
for select to authenticated using (seatrelay_private.can_manage_seats(event_id));
