create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references public.profiles(user_id) on delete restrict,
  name text not null check (char_length(name) between 1 and 100 and name = btrim(name)),
  slug text not null check (char_length(slug) between 3 and 64 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug)
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id text not null references public.profiles(user_id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'organizer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index organization_members_user_id_idx on public.organization_members (user_id, organization_id);

create trigger organizations_set_updated_at
before update on public.organizations
for each row execute function seatrelay_private.set_updated_at();

create trigger organization_members_set_updated_at
before update on public.organization_members
for each row execute function seatrelay_private.set_updated_at();

-- Membership policies need to check organization ownership without recursively
-- applying the organization read policy, which reads memberships.
create function seatrelay_private.owns_organization(target_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations
    where id = target_id and owner_id = (select auth.uid())
  );
$$;

revoke all on function seatrelay_private.owns_organization(uuid) from public, anon;
grant usage on schema seatrelay_private to authenticated;
grant execute on function seatrelay_private.owns_organization(uuid) to authenticated;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
revoke all on public.organizations, public.organization_members from public, anon, authenticated;
grant select on public.organizations, public.organization_members to authenticated;
grant insert (name, slug), update (name, slug) on public.organizations to authenticated;
grant insert (organization_id, user_id, role), update (role) on public.organization_members to authenticated;
grant delete on public.organization_members to authenticated;

create policy organizations_read_accessible on public.organizations for select to authenticated
using (
  owner_id = (select auth.uid()) or exists (
    select 1 from public.organization_members as membership
    where membership.organization_id = organizations.id
      and membership.user_id = (select auth.uid())
  )
);

create policy organizations_create_owned on public.organizations for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy organizations_update_owned on public.organizations for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy organization_members_read_self_or_owned on public.organization_members for select to authenticated
using (user_id = (select auth.uid()) or seatrelay_private.owns_organization(organization_id));

create policy organization_members_add_to_owned on public.organization_members for insert to authenticated
with check (
  user_id <> (select auth.uid()) and seatrelay_private.owns_organization(organization_id)
);

create policy organization_members_update_owned on public.organization_members for update to authenticated
using (seatrelay_private.owns_organization(organization_id))
with check (user_id <> (select auth.uid()) and seatrelay_private.owns_organization(organization_id));

create policy organization_members_remove_from_owned on public.organization_members for delete to authenticated
using (seatrelay_private.owns_organization(organization_id));
