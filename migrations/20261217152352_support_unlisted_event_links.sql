alter table public.events add column visibility text not null default 'public'
 check(visibility in ('public','unlisted'));
grant select(visibility) on public.events to anon;
grant insert(visibility),update(visibility) on public.events to authenticated;
alter policy events_read_public on public.events using(status='published' and visibility='public');
alter policy events_read_public_or_managed on public.events using(
 (status='published' and visibility='public') or seatrelay_private.can_manage_events(organization_id));
-- The UUID is shareable. Only return fields already allowed on a public listing.
create function public.published_event(p_id uuid)
returns table(id uuid,title text,description text,category text,venue text,city text,capacity integer,
 timezone text,starts_at timestamptz,registration_closes_at timestamptz,confirmation_deadline timestamptz,
 registration_paused boolean,offer_window_minutes integer)
language sql stable security definer set search_path='' as $$
 select e.id,e.title,e.description,e.category,e.venue,e.city,e.capacity,e.timezone,e.starts_at,
 e.registration_closes_at,e.confirmation_deadline,e.registration_paused,e.offer_window_minutes
 from public.events e where e.id=p_id and e.status='published'
$$;
revoke all on function public.published_event(uuid) from public;
grant execute on function public.published_event(uuid) to anon,authenticated;
