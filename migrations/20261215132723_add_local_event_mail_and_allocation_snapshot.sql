create table seatrelay_private.event_mail (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  recipient_id text not null references public.profiles(user_id) on delete cascade,
  offer_id uuid references public.seat_offers(id) on delete cascade,
  kind text not null check (kind in ('seat_offer', 'event_canceled')),
  available_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 0,
  claim_token uuid,
  delivered_at timestamptz,
  check ((kind = 'seat_offer') = (offer_id is not null))
);
alter table seatrelay_private.event_mail enable row level security;
revoke all on seatrelay_private.event_mail from public, anon, authenticated;
create unique index event_mail_offer_idx on seatrelay_private.event_mail (offer_id) where offer_id is not null;
create unique index event_mail_cancel_idx on seatrelay_private.event_mail (event_id, recipient_id) where kind = 'event_canceled';
create index event_mail_pending_idx on seatrelay_private.event_mail (available_at, id) where delivered_at is null;

create function seatrelay_private.queue_seat_offer_mail()
returns trigger language plpgsql set search_path = ''
as $$
begin
  insert into seatrelay_private.event_mail (event_id, recipient_id, offer_id, kind)
  select new.event_id, r.attendee_id, new.id, 'seat_offer'
  from public.waitlist_entries w join public.event_registrations r on r.id = w.registration_id
  where w.id = new.waitlist_entry_id
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function seatrelay_private.queue_seat_offer_mail() from public, anon, authenticated;
create trigger queue_seat_offer_mail
after insert on public.seat_offers for each row execute function seatrelay_private.queue_seat_offer_mail();

create function seatrelay_private.queue_event_cancellation_mail()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  -- Read the affected attendees before the existing AFTER trigger closes registrations.
  insert into seatrelay_private.event_mail (event_id, recipient_id, kind)
  select new.id, attendee_id, 'event_canceled'
  from public.event_registrations
  where event_id = new.id and status in ('confirmed', 'waitlisted')
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function seatrelay_private.queue_event_cancellation_mail() from public, anon, authenticated;
create trigger queue_event_cancellation_mail
before update of status on public.events for each row
when (old.status = 'published' and new.status = 'canceled')
execute function seatrelay_private.queue_event_cancellation_mail();

create function seatrelay_private.claim_event_mail(target_event uuid)
returns table (id uuid, claim_token uuid, event_id uuid, kind text, email text, title text, expires_at timestamptz, timezone text)
language sql volatile set search_path = ''
as $$
  with candidate as materialized (
    select m.id, u.email, e.title, o.expires_at, e.timezone
    from seatrelay_private.event_mail m
    join public.events e on e.id = m.event_id
    join auth."user" u on u.id = m.recipient_id and u."emailVerified"
    left join public.seat_offers o on o.id = m.offer_id and o.event_id = m.event_id
    where m.delivered_at is null and m.attempts < 8 and m.available_at <= statement_timestamp()
      and (target_event is null or m.event_id = target_event)
      and (m.kind = 'event_canceled' or
        (e.status = 'published' and o.status = 'active' and o.expires_at > statement_timestamp()))
    order by m.available_at, m.id
    limit 1 for update of m skip locked
  ), claimed as (
    update seatrelay_private.event_mail m
    set claim_token = pg_catalog.gen_random_uuid(), attempts = m.attempts + 1,
        available_at = statement_timestamp() + interval '90 seconds'
    from candidate c where m.id = c.id
    returning m.id, m.claim_token, m.event_id, m.kind
  )
  select m.id, m.claim_token, m.event_id, m.kind, c.email, c.title, c.expires_at, c.timezone
  from claimed m join candidate c on c.id = m.id;
$$;
revoke all on function seatrelay_private.claim_event_mail(uuid) from public, anon, authenticated;

create function seatrelay_private.finish_event_mail(message_id uuid, lease uuid, delivered boolean)
returns boolean language sql volatile set search_path = ''
as $$
  with finished as (
    update seatrelay_private.event_mail m
    set delivered_at = case when delivered then statement_timestamp() end,
        available_at = statement_timestamp() + make_interval(secs => least(300, 5 * (1 << attempts))),
        claim_token = null
    where m.id = message_id and m.claim_token = lease
    returning m.id
  )
  select exists (select 1 from finished);
$$;
revoke all on function seatrelay_private.finish_event_mail(uuid, uuid, boolean) from public, anon, authenticated;

create function public.event_allocation_snapshot(p_event_id uuid)
returns jsonb language plpgsql stable set search_path = ''
as $$
begin
  if not seatrelay_private.can_manage_seats(p_event_id) then
    raise insufficient_privilege using message = 'Organizer access is required for this event.';
  end if;

  return (
    select jsonb_build_object(
      'capacity', e.capacity,
      'confirmed', registrations.confirmed,
      'waiting', seats_waiting.total,
      'offers', offers.active,
      'unreserved', greatest(0, e.capacity - registrations.confirmed - offers.active),
      'recovered', offers.accepted,
      'checkedIn', admissions.total,
      'activity', coalesce(activity.items, '[]'::jsonb)
    )
    from public.events e
    cross join lateral (select count(*) as confirmed from public.event_registrations
      where event_id = e.id and status = 'confirmed') registrations
    cross join lateral (select count(*) as total from public.waitlist_entries
      where event_id = e.id and status = 'waiting') seats_waiting
    cross join lateral (select count(*) filter (where status = 'active') as active,
      count(*) filter (where status = 'accepted') as accepted from public.seat_offers
      where event_id = e.id) offers
    cross join lateral (select count(*) as total from public.check_ins where event_id = e.id) admissions
    cross join lateral (select jsonb_agg(to_jsonb(log) order by log.id desc) as items from (
      select id, action, created_at from public.allocation_logs where event_id = e.id order by id desc limit 8
    ) log) activity
    where e.id = p_event_id
  );
end;
$$;
revoke all on function public.event_allocation_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.event_allocation_snapshot(uuid) to authenticated;
