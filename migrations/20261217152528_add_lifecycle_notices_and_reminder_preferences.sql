alter table public.profiles add column event_updates boolean not null default false;
grant update(event_updates) on public.profiles to authenticated;

create table public.event_notices (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events on delete cascade,
 recipient_id text not null references public.profiles on delete cascade,
 kind text not null check(kind in ('confirmed','waitlisted','accepted','expired','canceled','reminder')),
 created_at timestamptz not null default clock_timestamp(),
 is_read boolean not null default false,
 unique(event_id,recipient_id,kind)
);
create index event_notices_inbox on public.event_notices(recipient_id,created_at desc);
alter table public.event_notices enable row level security;
revoke all on public.event_notices from public,anon,authenticated;
grant select,update(is_read) on public.event_notices to authenticated;
create policy notice_self on public.event_notices to authenticated
 using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));

create function seatrelay_private.record_notice() returns trigger language plpgsql set search_path='' as $$
declare label text;
begin
 label:=new.status;
 if tg_op='UPDATE' then
   if old.status=new.status then return new; end if;
   if new.status='confirmed' then label:='accepted'; end if;
   if new.status='canceled' and not exists(select from public.events where id=new.event_id and status='canceled') then return new; end if;
 end if;
 insert into public.event_notices(event_id,recipient_id,kind)
 values(new.event_id,new.attendee_id,label) on conflict do nothing;
 return new;
end $$;
revoke all on function seatrelay_private.record_notice() from public,anon,authenticated;
create trigger record_notice after insert or update of status on public.event_registrations
for each row execute function seatrelay_private.record_notice();

create function seatrelay_private.remind_attendees() returns integer language sql set search_path='' as $$
 with added as (
 insert into public.event_notices(event_id,recipient_id,kind)
 select e.id,r.attendee_id,'reminder' from public.events e join public.event_registrations r on r.event_id=e.id
 join public.profiles p on p.user_id=r.attendee_id
 where e.status='published' and r.status='confirmed' and p.event_updates
 and e.starts_at>now() and e.starts_at<=now()+interval '24 hours'
 and r.updated_at<=e.starts_at-interval '24 hours'
 on conflict do nothing returning id)
 select count(*)::integer from added
$$;
revoke all on function seatrelay_private.remind_attendees() from public,anon,authenticated;

-- Separate optional updates from transactional offers and cancellations.
create table seatrelay_private.update_mail (
 id uuid primary key references public.event_notices on delete cascade,
 sent_at timestamptz, lease uuid, retry_at timestamptz not null default now(), attempts integer not null default 0
);
alter table seatrelay_private.update_mail enable row level security;
revoke all on seatrelay_private.update_mail from public,anon,authenticated;
create index update_mail_due on seatrelay_private.update_mail(retry_at) where sent_at is null;
create function seatrelay_private.enqueue_update() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind<>'canceled' and exists(select from public.profiles where user_id=new.recipient_id and event_updates) then
   insert into seatrelay_private.update_mail(id) values(new.id);
 end if;
 return new;
end $$;
revoke all on function seatrelay_private.enqueue_update() from public,anon,authenticated;
create trigger enqueue_update after insert on public.event_notices for each row execute function seatrelay_private.enqueue_update();
