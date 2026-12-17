-- Add registration pause/resume flag and configurable per-event offer window.
-- Preserves existing events.status values ('draft', 'published', 'canceled')
-- so published events remain visible, check-in stays open, and existing tickets
-- stay valid while new sign-ups are paused.

alter table public.events
  add column registration_paused boolean not null default false,
  add column offer_window_minutes integer not null default 15
    check (offer_window_minutes between 1 and 1440);

grant select (registration_paused, offer_window_minutes) on public.events to anon;
grant insert (registration_paused, offer_window_minutes) on public.events to authenticated;
grant update (registration_paused, offer_window_minutes) on public.events to authenticated;

create or replace function seatrelay_private.reconcile_seats(event_row public.events, action_time timestamptz)
returns void language plpgsql set search_path = ''
as $$
declare
  free_seats bigint;
begin
  with expired as (
    update public.seat_offers o set status = 'expired', resolved_at = action_time
    where o.event_id = event_row.id and o.status = 'active' and o.expires_at <= action_time
    returning o.waitlist_entry_id
  ), closed as (
    update public.waitlist_entries w set status = 'closed'
    from expired where w.id = expired.waitlist_entry_id
    returning w.registration_id
  )
  update public.event_registrations r set status = 'expired'
  from closed where r.id = closed.registration_id;

  if event_row.confirmation_deadline <= action_time then
    with closed as (
      update public.waitlist_entries set status = 'closed'
      where event_id = event_row.id and status = 'waiting'
      returning registration_id
    )
    update public.event_registrations r set status = 'expired'
    from closed where r.id = closed.registration_id;
    return;
  end if;

  free_seats := event_row.capacity - seatrelay_private.reserved_seats(event_row.id);
  if free_seats <= 0 then return; end if;

  with fifo as (
    select w.id from public.waitlist_entries w
    where w.event_id = event_row.id and w.status = 'waiting'
    order by w.id limit free_seats
  ), offered as (
    update public.waitlist_entries w set status = 'offered'
    from fifo where w.id = fifo.id
    returning w.id
  )
  insert into public.seat_offers (event_id, waitlist_entry_id, created_at, expires_at)
  select event_row.id, id, action_time,
    least(action_time + pg_catalog.make_interval(mins => event_row.offer_window_minutes), event_row.confirmation_deadline)
  from offered;
end;
$$;

create or replace function seatrelay_private.apply_seat_action(target_event uuid, command text, target_offer uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  attendee text := (select auth.uid());
  event_row public.events%rowtype;
  registration public.event_registrations%rowtype;
  entry public.waitlist_entries%rowtype;
  offer public.seat_offers%rowtype;
  action_time timestamptz;
  next_status text;
begin
  if attendee is null then raise insufficient_privilege using message = 'Sign in to manage a seat.'; end if;
  if command is null or command not in ('register', 'cancel', 'accept_offer', 'decline_offer') then
    raise invalid_parameter_value using message = 'Unknown seat action.';
  end if;

  select * into event_row from public.events
  where id = target_event and status = 'published' for update;
  if not found then return 'event_unavailable'; end if;

  select * into registration from public.event_registrations
  where event_id = target_event and attendee_id = attendee;

  if command = 'register' and registration.id is null then
    if seatrelay_private.can_manage_events(event_row.organization_id) then
      return 'event_staff';
    end if;
    if event_row.registration_paused then
      return 'registration_paused';
    end if;
    action_time := clock_timestamp();
    if action_time >= event_row.registration_closes_at then return 'registration_closed'; end if;
    if not exists (select 1 from auth."user" where id = attendee and "emailVerified") then
      return 'verification_required';
    end if;
    insert into public.profiles (user_id, display_name)
    select id, coalesce(nullif(btrim(left(btrim(name), 80)), ''), 'SeatRelay member')
    from auth."user" where id = attendee
    on conflict (user_id) do nothing;

    perform seatrelay_private.reconcile_seats(event_row, action_time);
    next_status := case when seatrelay_private.reserved_seats(target_event) < event_row.capacity
      then 'confirmed' else 'waitlisted' end;
    insert into public.event_registrations (event_id, attendee_id, status)
    values (target_event, attendee, next_status) returning * into registration;
    if next_status = 'waitlisted' then
      insert into public.waitlist_entries (event_id, registration_id) values (target_event, registration.id);
    end if;
    return next_status;
  end if;

  if registration.id is null then return 'not_registered'; end if;
  select * into entry from public.waitlist_entries where registration_id = registration.id;
  if command in ('accept_offer', 'decline_offer') and not exists (
    select 1 from public.seat_offers o where o.id = target_offer and o.waitlist_entry_id = entry.id
  ) then
    return 'offer_unavailable';
  end if;

  action_time := clock_timestamp();
  perform seatrelay_private.reconcile_seats(event_row, action_time);
  select * into strict registration from public.event_registrations where id = registration.id;
  if command = 'register' then return registration.status; end if;

  if command = 'cancel' then
    if registration.status in ('canceled', 'expired') then return registration.status; end if;
    if action_time >= event_row.starts_at then return 'event_started'; end if;
    update public.seat_offers set status = 'revoked', resolved_at = action_time
    where waitlist_entry_id = entry.id and status = 'active';
    update public.waitlist_entries set status = 'closed' where id = entry.id and status in ('waiting', 'offered');
    update public.event_registrations set status = 'canceled' where id = registration.id;
    perform seatrelay_private.reconcile_seats(event_row, action_time);
    return 'canceled';
  end if;

  select * into strict offer from public.seat_offers where id = target_offer;
  if offer.status = 'expired' then return 'expired'; end if;
  if offer.status = 'accepted' and command = 'accept_offer' then return registration.status; end if;
  if offer.status = 'declined' and command = 'decline_offer' then return 'canceled'; end if;
  if offer.status <> 'active' then return 'offer_unavailable'; end if;

  if command = 'accept_offer' then
    update public.seat_offers set status = 'accepted', resolved_at = action_time where id = offer.id;
    update public.waitlist_entries set status = 'fulfilled' where id = entry.id;
    update public.event_registrations set status = 'confirmed' where id = registration.id;
    return 'confirmed';
  end if;

  update public.seat_offers set status = 'declined', resolved_at = action_time where id = offer.id;
  update public.waitlist_entries set status = 'closed' where id = entry.id;
  update public.event_registrations set status = 'canceled' where id = registration.id;
  perform seatrelay_private.reconcile_seats(event_row, action_time);
  return 'canceled';
end;
$$;

create or replace function public.organizer_analytics(p_organization_id uuid)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  observed_at timestamptz := pg_catalog.statement_timestamp();
begin
  if p_organization_id is null or not seatrelay_private.can_manage_events(p_organization_id) then
    raise insufficient_privilege using message = 'Organizer access is required for this report.';
  end if;

  return (
    with measured as materialized (
      select e.id, e.title, e.starts_at, e.timezone, e.capacity,
        e.starts_at <= observed_at - interval '24 hours' as settled,
        e.starts_at > observed_at as upcoming,
        (not e.registration_paused and e.registration_closes_at > observed_at) as registration_open,
        registrations.registrations, registrations.confirmed, registrations.waiting,
        queue.joined, queue.offered, queue.recovered, queue.active_offers,
        admissions.checked_in, admissions.recovered_check_ins
      from public.events e
      cross join lateral (
        select count(*) as registrations,
          count(*) filter (where r.status = 'confirmed') as confirmed,
          count(*) filter (where r.status = 'waitlisted') as waiting
        from public.event_registrations r where r.event_id = e.id
      ) registrations
      cross join lateral (
        select count(*) as joined, count(o.id) as offered,
          count(*) filter (where o.status = 'accepted') as recovered,
          count(*) filter (where o.status = 'active' and o.expires_at > observed_at) as active_offers
        from public.waitlist_entries w
        left join public.seat_offers o on o.event_id = w.event_id and o.waitlist_entry_id = w.id
        where w.event_id = e.id
      ) queue
      cross join lateral (
        select count(*) as checked_in,
          count(*) filter (where o.status = 'accepted') as recovered_check_ins
        from public.check_ins c
        join public.tickets t on t.event_id = c.event_id and t.id = c.ticket_id
        left join public.waitlist_entries w on w.event_id = t.event_id and w.registration_id = t.registration_id
        left join public.seat_offers o on o.event_id = w.event_id and o.waitlist_entry_id = w.id
        where c.event_id = e.id
      ) admissions
      where e.organization_id = p_organization_id and e.status = 'published'
        and e.starts_at >= observed_at - interval '90 days'
        and e.starts_at < observed_at + interval '90 days'
    ), totals as (
      select count(*) as events,
        coalesce(sum(registrations), 0) as registrations,
        coalesce(sum(confirmed), 0) as confirmed,
        coalesce(sum(waiting), 0) as waiting,
        coalesce(sum(active_offers), 0) as active_offers,
        coalesce(sum(greatest(0, capacity - confirmed - active_offers)) filter (where registration_open), 0) as available,
        coalesce(sum(checked_in), 0) as checked_in,
        coalesce(sum(joined), 0) as joined,
        coalesce(sum(offered), 0) as offered,
        coalesce(sum(recovered), 0) as recovered,
        coalesce(sum(recovered_check_ins), 0) as recovered_check_ins,
        count(*) filter (where settled) as settled_events,
        coalesce(sum(capacity) filter (where settled), 0) as settled_capacity,
        coalesce(sum(checked_in) filter (where settled), 0) as settled_check_ins,
        count(*) filter (where settled and checked_in > 0) as history_events,
        coalesce(sum(confirmed) filter (where settled and checked_in > 0), 0) as history_confirmed,
        coalesce(sum(checked_in) filter (where settled and checked_in > 0), 0) as history_check_ins,
        count(*) filter (where upcoming) as upcoming_events,
        coalesce(sum(capacity) filter (where upcoming), 0) as upcoming_capacity,
        coalesce(sum(confirmed) filter (where upcoming), 0) as upcoming_confirmed,
        coalesce(sum(checked_in) filter (where upcoming), 0) as upcoming_check_ins
      from measured
    ), upcoming as (
      select id, title, starts_at, timezone, capacity, confirmed, checked_in
      from measured where upcoming order by starts_at, id limit 12
    ), recent as (
      select id, title, starts_at, timezone, capacity, confirmed, checked_in
      from measured where not upcoming order by starts_at desc, id limit 12
    )
    select jsonb_build_object(
      'as_of', observed_at,
      'totals', to_jsonb(totals),
      'upcoming', coalesce((select jsonb_agg(to_jsonb(upcoming) order by starts_at, id) from upcoming), '[]'::jsonb),
      'recent', coalesce((select jsonb_agg(to_jsonb(recent) order by starts_at desc, id) from recent), '[]'::jsonb)
    ) from totals
  );
end;
$$;
