alter table public.notifications add column is_read boolean not null default false;
grant update(is_read) on public.notifications to authenticated;
create policy recipient_receipts on public.notifications for update to authenticated
using (recipient_id=(select auth.uid())) with check (recipient_id=(select auth.uid()));

create table seatrelay_private.team_invites (
 id uuid primary key default gen_random_uuid(),
 org uuid not null references public.organizations on delete cascade,
 email text not null check(length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 team_role text not null check(team_role in ('member','organizer')),
 expires_at timestamptz not null default now()+interval '7 days',
 sent_at timestamptz, lease uuid, retry_at timestamptz not null default now(),
 attempts int not null default 0,
 unique(org,email)
);
create index invite_recipient on seatrelay_private.team_invites(email);
alter table seatrelay_private.team_invites enable row level security;
revoke all on seatrelay_private.team_invites from public,anon,authenticated;

create function public.team_invitations()
returns table(invite_id uuid,organization_id uuid,team_name text,address text,team_role text,deadline timestamptz,owned boolean)
language sql stable security definer set search_path='' as $$
 select i.id,i.org,o.name,i.email,i.team_role,i.expires_at,o.owner_id=auth.uid()
 from seatrelay_private.team_invites i join public.organizations o on o.id=i.org
 join auth."user" u on u.id=auth.uid()
 where i.expires_at>now() and (o.owner_id=u.id or (u."emailVerified" and lower(u.email)=i.email))
 order by i.expires_at
$$;
create function public.invite_teammate(p_org uuid,p_email text,p_role text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform 1 from public.organizations where id=p_org and owner_id=auth.uid() for update;
 if not found then raise insufficient_privilege; end if;
 delete from seatrelay_private.team_invites where org=p_org and expires_at<=now();
 if (select count(*) from seatrelay_private.team_invites where org=p_org)>=50 then raise exception 'Invitation limit'; end if;
 insert into seatrelay_private.team_invites(org,email,team_role) values(p_org,lower(trim(p_email)),p_role) returning id into result;
 return result;
end $$;
create function public.resolve_invitation(p_invite uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare item seatrelay_private.team_invites; recipient boolean; owns boolean;
begin
 select * into item from seatrelay_private.team_invites where id=p_invite for update;
 if not found or p_accept is null then return false; end if;
 owns:=exists(select from public.organizations where id=item.org and owner_id=auth.uid());
 recipient:=exists(select from auth."user" where id=auth.uid() and "emailVerified" and lower(email)=item.email);
 if p_accept then
   if owns or not recipient or item.expires_at<=clock_timestamp() then return false; end if;
   insert into public.organization_members(organization_id,user_id,role) values(item.org,auth.uid(),item.team_role) on conflict do nothing;
 elsif not (owns or recipient) then return false;
 end if;
 delete from seatrelay_private.team_invites where id=item.id;
 return true;
end $$;
revoke all on function public.team_invitations(),public.invite_teammate(uuid,text,text),public.resolve_invitation(uuid,boolean) from public,anon;
grant execute on function public.team_invitations(),public.invite_teammate(uuid,text,text),public.resolve_invitation(uuid,boolean) to authenticated;
