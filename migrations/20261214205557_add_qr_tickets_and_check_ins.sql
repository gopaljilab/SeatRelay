create extension if not exists pgcrypto with schema extensions cascade;

create table seatrelay_private.ticket_signing_key (
  singleton boolean primary key default true check (singleton),
  key_bytes bytea not null check (octet_length(key_bytes) = 32)
);
alter table seatrelay_private.ticket_signing_key enable row level security;
revoke all on seatrelay_private.ticket_signing_key from public, anon, authenticated;
insert into seatrelay_private.ticket_signing_key (key_bytes) values (extensions.gen_random_bytes(32));

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  registration_id uuid not null unique,
  token_digest bytea not null unique check (octet_length(token_digest) = 32),
  issued_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  unique (event_id, id),
  foreign key (event_id, registration_id) references public.event_registrations(event_id, id) on delete cascade
);
create index tickets_event_registration_idx on public.tickets (event_id, registration_id);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  ticket_id uuid not null unique,
  checked_in_by text not null,
  checked_in_at timestamptz not null default clock_timestamp(),
  foreign key (event_id, ticket_id) references public.tickets(event_id, id) on delete cascade
);
create index check_ins_event_ticket_idx on public.check_ins (event_id, ticket_id);

alter table public.tickets enable row level security;
alter table public.check_ins enable row level security;
revoke all on public.tickets, public.check_ins from public, anon, authenticated;
grant select (id, event_id, registration_id, issued_at, revoked_at) on public.tickets to authenticated;
grant select (id, event_id, ticket_id, checked_in_at) on public.check_ins to authenticated;

create policy tickets_read_attendee_or_managed on public.tickets for select to authenticated
using (exists (select 1 from public.event_registrations r where r.id = registration_id));

create policy check_ins_read_attendee_or_managed on public.check_ins for select to authenticated
using (exists (select 1 from public.tickets t where t.id = ticket_id));

-- Ticket displays are repeatable without retaining the raw bearer code.
-- Only the private key and each ticket's lookup digest are persisted.
create function seatrelay_private.ticket_bearer(ticket uuid)
returns text language sql stable set search_path = ''
as $$
  select 'SR5-' || pg_catalog.encode(
    extensions.hmac(pg_catalog.convert_to('seatrelay-ticket-v1:' || ticket::text, 'UTF8'), key_bytes, 'sha256'),
    'hex'
  )
  from seatrelay_private.ticket_signing_key where singleton;
$$;

create function seatrelay_private.sync_registration_ticket()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  ticket uuid;
begin
  if new.status = 'confirmed' then
    if tg_op = 'UPDATE' and old.status = 'confirmed' then return new; end if;

    ticket := pg_catalog.gen_random_uuid();
    insert into public.tickets (id, event_id, registration_id, token_digest)
    values (
      ticket, new.event_id, new.id,
      pg_catalog.sha256(pg_catalog.convert_to(seatrelay_private.ticket_bearer(ticket), 'UTF8'))
    )
    on conflict (registration_id) do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'confirmed' then
    update public.tickets set revoked_at = clock_timestamp()
    where registration_id = new.id and revoked_at is null;
  end if;
  return new;
end;
$$;
create trigger registration_sync_ticket
after insert or update of status on public.event_registrations
for each row execute function seatrelay_private.sync_registration_ticket();

with issued as materialized (
  select pg_catalog.gen_random_uuid() as id, r.event_id, r.id as registration_id
  from public.event_registrations r join public.events e on e.id = r.event_id
  where r.status = 'confirmed' and e.status = 'published'
)
insert into public.tickets (id, event_id, registration_id, token_digest)
select id, event_id, registration_id,
  pg_catalog.sha256(pg_catalog.convert_to(seatrelay_private.ticket_bearer(id), 'UTF8'))
from issued on conflict (registration_id) do nothing;

-- Whole-event cancellation still closes registrations. A normal cancellation
-- cannot release an already-admitted attendee's seat back into the queue.
create function seatrelay_private.guard_checked_in_registration()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if exists (
    select 1 from public.tickets t
    join public.check_ins c on c.ticket_id = t.id
    join public.events e on e.id = t.event_id
    where t.registration_id = old.id and e.status = 'published'
  ) then
    raise check_violation using message = 'A checked-in registration cannot be canceled.';
  end if;
  return new;
end;
$$;
create trigger registration_guard_admission
before update of status on public.event_registrations
for each row when (old.status = 'confirmed' and new.status = 'canceled')
execute function seatrelay_private.guard_checked_in_registration();

create function seatrelay_private.attendee_tickets()
returns table (
  ticket_id uuid, event_id uuid, event_title text, starts_at timestamptz,
  timezone text, ticket_status text, checked_in_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select t.id, e.id, e.title, e.starts_at, e.timezone,
    case when c.id is not null then 'checked_in'
         when t.revoked_at is null and r.status = 'confirmed' and e.status = 'published' then 'ready'
         else 'revoked' end,
    c.checked_in_at
  from public.tickets t
  join public.event_registrations r on r.id = t.registration_id
  join public.events e on e.id = t.event_id
  left join public.check_ins c on c.ticket_id = t.id
  where r.attendee_id = (select auth.uid())
  order by e.starts_at, e.id, t.id;
$$;

create function public.my_tickets()
returns table (
  ticket_id uuid, event_id uuid, event_title text, starts_at timestamptz,
  timezone text, ticket_status text, checked_in_at timestamptz
)
language sql stable set search_path = ''
as $$ select * from seatrelay_private.attendee_tickets(); $$;

create function seatrelay_private.attendee_ticket_code(target_ticket uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select seatrelay_private.ticket_bearer(t.id)
  from public.tickets t
  join public.event_registrations r on r.id = t.registration_id
  join public.events e on e.id = t.event_id
  where t.id = target_ticket and r.attendee_id = (select auth.uid())
    and r.status = 'confirmed' and t.revoked_at is null and e.status = 'published'
    and not exists (select 1 from public.check_ins c where c.ticket_id = t.id);
$$;

create function public.my_ticket_code(p_ticket_id uuid)
returns text language sql stable set search_path = ''
as $$ select seatrelay_private.attendee_ticket_code(p_ticket_id); $$;

create function seatrelay_private.redeem_ticket(target_event uuid, bearer text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  staff text := (select auth.uid());
  event_status text;
  ticket public.tickets%rowtype;
  attendee_name text;
  admitted_at timestamptz;
  result text;
begin
  if staff is null or not seatrelay_private.can_manage_seats(target_event) then
    return jsonb_build_object('outcome', 'forbidden');
  end if;

  if bearer is null or octet_length(bearer) <> 68 or bearer !~ '^SR5-[0-9a-f]{64}$' then
    return jsonb_build_object('outcome', 'invalid_ticket');
  end if;

  -- Use the same lock as registration cancellation and the allocation engine.
  select status into event_status from public.events where id = target_event for update;
  if not seatrelay_private.can_manage_seats(target_event) then
    return jsonb_build_object('outcome', 'forbidden');
  end if;
  if event_status is distinct from 'published' then
    return jsonb_build_object('outcome', 'event_unavailable');
  end if;

  select * into ticket from public.tickets
  where event_id = target_event and token_digest = pg_catalog.sha256(pg_catalog.convert_to(bearer, 'UTF8'));
  if not found then return jsonb_build_object('outcome', 'invalid_ticket'); end if;

  select p.display_name into attendee_name
  from public.event_registrations r
  join public.profiles p on p.user_id = r.attendee_id
  where r.id = ticket.registration_id and r.status = 'confirmed';
  if ticket.revoked_at is not null or attendee_name is null then
    return jsonb_build_object('outcome', 'revoked_ticket');
  end if;

  insert into public.check_ins (event_id, ticket_id, checked_in_by)
  values (target_event, ticket.id, staff)
  on conflict (ticket_id) do nothing
  returning checked_in_at into admitted_at;

  if found then
    result := 'checked_in';
  else
    select c.checked_in_at into strict admitted_at from public.check_ins c where c.ticket_id = ticket.id;
    result := 'already_checked_in';
  end if;

  return jsonb_build_object('outcome', result, 'checked_in_at', admitted_at, 'attendee_name', attendee_name);
end;
$$;

create function public.record_check_in(p_event_id uuid, p_code text)
returns jsonb language sql volatile set search_path = ''
as $$ select seatrelay_private.redeem_ticket(p_event_id, p_code); $$;

revoke all on function seatrelay_private.ticket_bearer(uuid),
  seatrelay_private.sync_registration_ticket(), seatrelay_private.guard_checked_in_registration(),
  public.my_tickets(), seatrelay_private.attendee_tickets(),
  public.my_ticket_code(uuid), seatrelay_private.attendee_ticket_code(uuid),
  public.record_check_in(uuid, text), seatrelay_private.redeem_ticket(uuid, text)
from public, anon, authenticated;
grant execute on function public.my_tickets(), seatrelay_private.attendee_tickets(),
  public.my_ticket_code(uuid), seatrelay_private.attendee_ticket_code(uuid),
  public.record_check_in(uuid, text), seatrelay_private.redeem_ticket(uuid, text)
to authenticated;
