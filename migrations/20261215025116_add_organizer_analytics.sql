-- add_organizer_analytics

-- Compute a consistent organization snapshot without bypassing source-table RLS.
create function public.organizer_analytics(p_organization_id uuid)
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
        e.registration_closes_at > observed_at as registration_open,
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

revoke all on function public.organizer_analytics(uuid) from public, anon, authenticated;
grant execute on function public.organizer_analytics(uuid) to authenticated;
