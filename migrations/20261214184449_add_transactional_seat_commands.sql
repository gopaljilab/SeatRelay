create function seatrelay_private.log_registration()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or old.status is distinct from new.status then
    insert into public.allocation_logs (event_id, registration_id, action, actor_id)
    values (new.event_id, new.id, 'registration_' || new.status, (select auth.uid()));
  end if;
  return new;
end;
$$;
create trigger seat_registration_log
after insert or update of status on public.event_registrations
for each row execute function seatrelay_private.log_registration();
create trigger seat_registration_updated_at
before update on public.event_registrations
for each row execute function seatrelay_private.set_updated_at();

create function seatrelay_private.log_offer()
returns trigger language plpgsql set search_path = ''
as $$
declare
  registration public.event_registrations%rowtype;
begin
  select r.* into strict registration
  from public.waitlist_entries w
  join public.event_registrations r on r.id = w.registration_id
  where w.id = new.waitlist_entry_id;

  if tg_op = 'INSERT' then
    insert into public.notifications (event_id, offer_id, recipient_id)
    values (new.event_id, new.id, registration.attendee_id);
  end if;

  if tg_op = 'INSERT' or old.status is distinct from new.status then
    insert into public.allocation_logs (event_id, registration_id, offer_id, action, actor_id)
    values (new.event_id, registration.id, new.id,
      case when tg_op = 'INSERT' then 'offer_created' else 'offer_' || new.status end,
      (select auth.uid()));
  end if;
  return new;
end;
$$;
create trigger seat_offer_log
after insert or update of status on public.seat_offers
for each row execute function seatrelay_private.log_offer();

create function seatrelay_private.reserved_seats(target_event uuid)
returns bigint language sql stable set search_path = ''
as $$
  select
    (select count(*) from public.event_registrations where event_id = target_event and status = 'confirmed')
    + (select count(*) from public.seat_offers where event_id = target_event and status = 'active');
$$;

-- All callers hold the same event row lock. Queue IDs are assigned under that
-- lock, so they order successful joins even when clock times are identical.
create function seatrelay_private.reconcile_seats(event_row public.events, action_time timestamptz)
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
    least(action_time + interval '15 minutes', event_row.confirmation_deadline)
  from offered;
end;
$$;

create function seatrelay_private.apply_seat_action(target_event uuid, command text, target_offer uuid)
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

create function public.seat_action(p_event_id uuid, p_action text, p_offer_id uuid default null)
returns text language sql volatile set search_path = ''
as $$ select seatrelay_private.apply_seat_action(p_event_id, p_action, p_offer_id); $$;

revoke all on function public.seat_action(uuid, text, uuid), seatrelay_private.apply_seat_action(uuid, text, uuid)
from public, anon, authenticated;
grant execute on function public.seat_action(uuid, text, uuid), seatrelay_private.apply_seat_action(uuid, text, uuid)
to authenticated;

-- The caller can see only their registrations and offer metadata. Queue ranks
-- require a count of earlier private entries; no other attendee IDs are returned.
create function seatrelay_private.attendee_seats(target_event uuid)
returns table (
  registration_id uuid, event_id uuid, event_title text, event_status text,
  starts_at timestamptz, timezone text, registration_status text,
  queue_position bigint, offer_id uuid, offer_deadline timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select r.id, e.id, e.title, e.status, e.starts_at, e.timezone, r.status,
    case when w.status = 'waiting' then 1 + (
      select count(*) from public.waitlist_entries earlier
      where earlier.event_id = e.id and earlier.status = 'waiting' and earlier.id < w.id
    ) end,
    o.id, o.expires_at
  from public.event_registrations r
  join public.events e on e.id = r.event_id
  left join public.waitlist_entries w on w.registration_id = r.id
  left join public.seat_offers o on o.waitlist_entry_id = w.id and o.status = 'active'
  where r.attendee_id = (select auth.uid()) and (target_event is null or e.id = target_event)
  order by e.starts_at, e.id;
$$;

create function public.my_seats(p_event_id uuid default null)
returns table (
  registration_id uuid, event_id uuid, event_title text, event_status text,
  starts_at timestamptz, timezone text, registration_status text,
  queue_position bigint, offer_id uuid, offer_deadline timestamptz
)
language sql stable set search_path = ''
as $$ select * from seatrelay_private.attendee_seats(p_event_id); $$;

revoke all on function public.my_seats(uuid), seatrelay_private.attendee_seats(uuid)
from public, anon, authenticated;
grant execute on function public.my_seats(uuid), seatrelay_private.attendee_seats(uuid) to authenticated;

-- An event edit already owns the event lock. Check reductions and recover seats
-- on capacity/deadline changes inside that same transaction.
create function seatrelay_private.sync_seats_after_event_edit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  action_time timestamptz := clock_timestamp();
begin
  if new.status = 'canceled' then
    update public.seat_offers set status = 'revoked', resolved_at = action_time
    where event_id = new.id and status = 'active';
    update public.waitlist_entries set status = 'closed'
    where event_id = new.id and status in ('waiting', 'offered');
    update public.event_registrations set status = 'canceled'
    where event_id = new.id and status in ('waitlisted', 'confirmed');
  elsif new.status = 'published' then
    if new.confirmation_deadline < old.confirmation_deadline then
      update public.seat_offers set expires_at = least(expires_at, new.confirmation_deadline)
      where event_id = new.id and status = 'active' and expires_at > new.confirmation_deadline;
    end if;
    perform seatrelay_private.reconcile_seats(new, action_time);
    if seatrelay_private.reserved_seats(new.id) > new.capacity then
      raise check_violation using message = 'Capacity cannot be lower than reserved seats.';
    end if;
  end if;
  return new;
end;
$$;

create trigger synchronize_event_seats
after update of status, capacity, confirmation_deadline on public.events
for each row
when ((old.status, old.capacity, old.confirmation_deadline)
   is distinct from (new.status, new.capacity, new.confirmation_deadline))
execute function seatrelay_private.sync_seats_after_event_edit();

-- The local worker calls this with the Amplify local database administrator.
-- No Data API role receives direct access to the scheduler.
create function seatrelay_private.sweep_seat_offers()
returns integer language plpgsql set search_path = ''
as $$
declare
  event_row public.events%rowtype;
  processed integer := 0;
  sweep_time timestamptz := clock_timestamp();
begin
  for event_row in
    select e.* from public.events e
    where e.status = 'published' and (
      exists (
        select 1 from public.seat_offers o
        where o.event_id = e.id and o.status = 'active' and o.expires_at <= sweep_time
      ) or (e.confirmation_deadline <= sweep_time and exists (
        select 1 from public.waitlist_entries w where w.event_id = e.id and w.status = 'waiting'
      ))
    )
    order by e.id limit 50 for update skip locked
  loop
    perform seatrelay_private.reconcile_seats(event_row, clock_timestamp());
    processed := processed + 1;
  end loop;
  return processed;
end;
$$;

revoke all on function seatrelay_private.log_registration(), seatrelay_private.log_offer(),
  seatrelay_private.reserved_seats(uuid), seatrelay_private.reconcile_seats(public.events, timestamptz),
  seatrelay_private.sync_seats_after_event_edit(), seatrelay_private.sweep_seat_offers()
from public, anon, authenticated;
