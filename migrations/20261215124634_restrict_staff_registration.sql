-- Keep new attendee reservations separate from the event's management role.
-- Existing attendee records and their actions remain available.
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

-- Read-only role check for the event UI, evaluated with caller privileges.
create function public.can_manage_event(p_event_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select seatrelay_private.can_manage_seats(p_event_id);
$$;

revoke all on function public.can_manage_event(uuid) from public, anon, authenticated;
grant execute on function public.can_manage_event(uuid) to authenticated;
