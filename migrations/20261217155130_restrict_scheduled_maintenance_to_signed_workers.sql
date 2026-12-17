-- Service-only entry points for a signed external scheduler. No browser grants.
create function public.run_seat_maintenance() returns jsonb
language plpgsql security definer set search_path='' as $$
declare processed integer;
begin
 processed:=seatrelay_private.sweep_seat_offers();
 return jsonb_build_object('processed',processed,'reminders',seatrelay_private.remind_attendees());
end $$;
create function public.claim_transactional_message() returns jsonb
language sql security definer set search_path='' as $$
 select to_jsonb(m) from seatrelay_private.claim_event_mail(null::uuid) m
$$;
create function public.finish_transactional_message(p_id uuid,p_lease uuid,p_sent boolean) returns boolean
language sql security definer set search_path='' as $$
 select seatrelay_private.finish_event_mail(p_id,p_lease,p_sent)
$$;
revoke all on function public.run_seat_maintenance(), public.claim_transactional_message(),
 public.finish_transactional_message(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.run_seat_maintenance(), public.claim_transactional_message(),
 public.finish_transactional_message(uuid,uuid,boolean) to service_role;
