import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Building2, Plus, Search, Shield, Users, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { PageState } from '../../components/ui'
import { z } from '../../lib/validation'
import { AccountGate } from '../auth/AccountGate'
import { requireBackend } from '../../lib/amplify'
import { useProfile } from '../auth/profiles'
import type { AccountUser } from '../auth/session'
import {
  addMember, createOrganization, listOrganizations, manageMember, organizationKey, readRoster, rosterKey,
} from './organization-data'
import type { Organization, TeamRole } from './organization-data'
import '@fontsource-variable/inter'
import '../workspaces/settings.css'

const organizationSchema = z.object({
  name: z.string().trim().min(1, 'Enter an organization name.').max(100),
  slug: z.string().trim().min(3).max(64).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens.'),
})

const memberSchema = z.object({
  user_id: z.string().trim().min(1, 'Enter a SeatRelay account ID.').max(128),
  role: z.enum(['member', 'organizer']),
})

const roleExplanations: Record<TeamRole, string> = {
  member: 'Read-only organization membership. Can view membership status without managing events or teammates.',
  organizer: 'Can create, edit, publish, check in attendees, and view analytics for this organization’s events.',
}

type OrgTab = 'team' | 'profile' | 'workspaces'

function initialsOf(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'OR')
}

export function OrganizationSettings() {
  return <AccountGate>{(user) => <Organizations key={user.id} user={user} />}</AccountGate>
}

function Organizations({ user }: { user: AccountUser }) {
  const profile = useProfile(user)
  const [selection, setSelection] = useState('')
  const [tab, setTab] = useState<OrgTab>('team')
  const query = useQuery({
    queryKey: organizationKey(user.id),
    queryFn: () => listOrganizations(user.id),
    enabled: profile.isSuccess,
  })

  if (profile.isPending || (query.isPending && profile.isSuccess)) {
    return (
      <div className="st-page">
        <PageState kind="loading" title="Loading organizations…" />
      </div>
    )
  }
  if (profile.isError || query.isError) {
    return (
      <div className="st-page">
        <PageState
          kind="error"
          title="Couldn’t load organizations"
          action={
            <button
              type="button"
              className="button button-outline"
              onClick={() => {
                if (profile.isError) void profile.refetch()
                else void query.refetch()
              }}
            >
              Try again
            </button>
          }
        />
      </div>
    )
  }

  const organizations = query.data ?? []
  const selected = organizations.find(({ id }) => id === selection) ?? organizations[0]

  return (
    <div className="st-page">
      <div className="st-heading">
        <div>
          <h1>Organization settings</h1>
          <p>Manage workspace membership, permissions and organizations.</p>
        </div>
        {selected && selected.access !== 'member' && (
          <Link className="button button-primary" to={`/organizer/events/new?organization=${selected.id}`}>
            Create an event <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>

      <Invitations userId={user.id} />
      {!selected ? (
        <>
          <section className="st-panel" style={{ marginBottom: 22 }}>
            <div className="st-panel-body" style={{ textAlign: 'center', paddingBlock: 40 }}>
              <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" style={{ width: 170, height: 'auto', marginInline: 'auto', marginBottom: 12 }} />
              <h2 style={{ fontSize: 22, fontWeight: 750 }}>No organizations yet</h2>
              <p style={{ color: 'var(--st-muted)', maxWidth: '42ch', margin: '6px auto 0' }}>
                Create your own organization below or share your account ID with an owner to join theirs.
              </p>
            </div>
          </section>
          <OrganizationForm userId={user.id} onCreated={(id) => { setSelection(id); setTab('team') }} />
        </>
      ) : (
        <>
          <div className="st-banner">
            <img className="st-banner-art" src="/badges.png" width={640} height={427} alt="" decoding="async" />
            <span className="st-kicker"><Building2 size={16} aria-hidden="true" /> Organization</span>
            <h2>{selected.name}</h2>
            <div className="st-meta">
              <span>{selected.slug}</span>
              <span className="st-meta-dot" aria-hidden="true" />
              <span className={`st-tag ${selected.access === 'owner' ? 'is-purple' : selected.access === 'organizer' ? 'is-blue' : ''}`}>
                {selected.access}
              </span>
            </div>
          </div>

          <div className="st-nav-tabs" role="tablist" aria-label="Organization settings sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'team'}
              className={tab === 'team' ? 'is-selected' : undefined}
              onClick={() => setTab('team')}
            >
              <Users size={16} aria-hidden="true" /> Team members
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'profile'}
              className={tab === 'profile' ? 'is-selected' : undefined}
              onClick={() => setTab('profile')}
            >
              <Building2 size={16} aria-hidden="true" /> Organization details
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'workspaces'}
              className={tab === 'workspaces' ? 'is-selected' : undefined}
              onClick={() => setTab('workspaces')}
            >
              My organizations <span className="st-count-pill">{organizations.length}</span>
            </button>
          </div>

          {tab === 'team' && (
            selected.access === 'owner'
              ? <TeamRoster key={selected.id} userId={user.id} organization={selected} />
              : (
                <section className="st-panel">
                  <div className="st-panel-head">
                    <h3>Team access</h3>
                    <span className={`st-tag ${selected.access === 'organizer' ? 'is-blue' : ''}`}>{selected.access}</span>
                  </div>
                  <div className="st-panel-body">
                    <p style={{ color: 'var(--st-muted)' }}>
                      Your role is <strong style={{ color: 'var(--st-ink)' }}>{selected.access}</strong>. Team membership changes are restricted to the organization owner.
                    </p>
                  </div>
                </section>
              )
          )}

          {tab === 'profile' && (
            <section className="st-panel">
              <div className="st-panel-head">
                <h3>Organization details</h3>
                <span className="st-tag is-purple">{selected.access} workspace</span>
              </div>
              <div className="st-panel-body">
                <div className="st-identity">
                  <span className="st-avatar is-lg is-sq" aria-hidden="true">{initialsOf(selected.name)}</span>
                  <div>
                    <h2>{selected.name}</h2>
                    <p>{selected.slug}</p>
                  </div>
                </div>
                {selected.access === 'owner' && <OrganizationForm key={selected.id} existing={selected} userId={user.id} onCreated={setSelection} />}
              </div>
            </section>
          )}

          {tab === 'workspaces' && (
            <>
              <section className="st-panel">
                <div className="st-panel-head">
                  <h3>Authorized workspaces</h3>
                  <span className="st-count-pill">{organizations.length}</span>
                </div>
                {organizations.map((org, index) => (
                  <div className="st-entry" key={org.id}>
                    <div className="st-entry-main">
                      <span className={`st-avatar is-sq tint${index % 4}`} aria-hidden="true">{initialsOf(org.name)}</span>
                      <div>
                        <h3>{org.name}</h3>
                        <small>{org.slug} · {org.access}</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={org.id === selected.id ? 'button button-primary' : 'button button-outline'}
                      onClick={() => {
                        setSelection(org.id)
                        setTab('team')
                      }}
                    >
                      {org.id === selected.id ? 'Manage team' : 'Switch'}
                    </button>
                  </div>
                ))}
              </section>
              <OrganizationForm userId={user.id} onCreated={(id) => { setSelection(id); setTab('team') }} />
            </>
          )}
        </>
      )}
    </div>
  )
}

function OrganizationForm({ userId, onCreated, existing }: { existing?: Organization; userId: string; onCreated: (id: string) => void }) {
  const cache = useQueryClient()
  const { register, handleSubmit, formState: { errors }, reset } = useForm({
    resolver: zodResolver(organizationSchema),
    defaultValues: { name: existing?.name ?? '', slug: existing?.slug ?? '' },
  })
  const create = useMutation({
    mutationFn: async (values: z.infer<typeof organizationSchema>) => {
      if (!existing) return createOrganization(values)
      const {data,error}=await requireBackend().from('organizations').update(values).eq('id',existing.id).select().single()
      if(error) throw error
      return data
    },
    onSuccess: async (organization) => {
      reset(existing ? {name: organization.name,slug: organization.slug} : undefined)
      onCreated(organization.id)
      await cache.invalidateQueries({ queryKey: organizationKey(userId) })
    },
  })

  return (
    <section className="st-panel">
      <div className="st-panel-head">
        <h3>{existing ? 'Edit organization' : 'New organization'}</h3>
      </div>
      <form className="st-panel-body" onSubmit={handleSubmit((values) => create.mutate(values))} noValidate>
        <div className="st-fields">
          <div className="field">
            <label htmlFor="organization-name">Organization name</label>
            <input
              id="organization-name"
              maxLength={100}
              {...register('name')}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'organization-name-error' : undefined}
            />
            {errors.name && <p className="field-error" id="organization-name-error">{errors.name.message}</p>}
          </div>
          <div className="field">
            <label htmlFor="organization-slug">Organization slug</label>
            <input
              id="organization-slug"
              maxLength={64}
              autoCapitalize="none"
              spellCheck={false}
              {...register('slug')}
              aria-invalid={Boolean(errors.slug)}
              aria-describedby="organization-slug-hint"
            />
            <p id="organization-slug-hint" className={errors.slug ? 'field-error' : 'form-hint'}>
              {errors.slug?.message ?? 'For example, bengaluru-devs.'}
            </p>
          </div>
        </div>
        {create.isSuccess && <p className="green-text" role="status" style={{ marginTop: 12 }}>Organization {existing ? 'saved' : 'created'}.</p>}
        {create.isError && <p className="field-error" role="alert" style={{ marginTop: 12 }}>Couldn’t save the organization. Check that you aren’t already using this slug.</p>}
        <div className="st-foot">
          <button className="button button-primary" type="submit" disabled={create.isPending}>
            <Plus size={16} aria-hidden="true" /> {create.isPending ? 'Saving…' : existing ? 'Save organization' : 'Create organization'}
          </button>
        </div>
      </form>
    </section>
  )
}

function TeamRoster({ userId, organization }: { userId: string; organization: Organization }) {
  const cache = useQueryClient()
  const key = rosterKey(userId, organization.id)
  const [search, setSearch] = useState('')
  const [rosterTab, setRosterTab] = useState<'members' | 'invitations'>('members')
  const [selectedRole, setSelectedRole] = useState<TeamRole>('member')
  const roster = useQuery({ queryKey: key, queryFn: () => readRoster(organization.id) })
  const { register, handleSubmit, formState: { errors }, reset } = useForm<z.infer<typeof memberSchema>>({
    resolver: zodResolver(memberSchema),
    defaultValues: { user_id: '', role: 'member' },
  })

  const add = useMutation({
    mutationFn: (values: z.infer<typeof memberSchema>) => addMember(organization.id, values),
    onSuccess: async () => {
      reset()
      setSelectedRole('member')
      await cache.invalidateQueries({ queryKey: key })
    },
  })
  const change = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: TeamRole | null }) =>
      manageMember(organization.id, memberId, role),
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
  })

  const members = roster.data ?? []
  const normalized = search.trim().toLowerCase()
  const filtered = members.filter((member) =>
    !normalized || `${member.user_id} ${member.role}`.toLowerCase().includes(normalized),
  )

  return (
    <>
      <section className="st-panel">
        <div className="st-panel-head">
          <h3>Add a teammate</h3>
        </div>
        <form className="st-panel-body" onSubmit={handleSubmit((values) => add.mutate(values))} noValidate>
          <div className="st-fields">
            <div className="field">
              <label htmlFor="member-id">Member account ID</label>
              <input
                id="member-id"
                maxLength={128}
                placeholder="Paste SeatRelay account ID"
                {...register('user_id')}
                aria-invalid={Boolean(errors.user_id)}
                aria-describedby={errors.user_id ? 'member-id-error' : undefined}
              />
              {errors.user_id && <p id="member-id-error" className="field-error">{errors.user_id.message}</p>}
            </div>
            <div className="field">
              <label htmlFor="member-role">Role</label>
              <select
                id="member-role"
                {...register('role', {
                  onChange: (event) => setSelectedRole(event.target.value === 'organizer' ? 'organizer' : 'member'),
                })}
              >
                <option value="member">Member</option>
                <option value="organizer">Organizer</option>
              </select>
            </div>
          </div>
          <div className="st-hint">
            <Shield size={16} aria-hidden="true" />
            <span>{roleExplanations[selectedRole]} Email invitations are not yet supported by the backend API, so members are added directly using their account ID.</span>
          </div>
          {add.isSuccess && <p role="status" className="green-text" style={{ marginTop: 12 }}>Member added.</p>}
          {add.isError && <p role="alert" className="field-error" style={{ marginTop: 12 }}>Couldn’t add this member. Check the account ID and current team list.</p>}
          {change.isError && <p role="alert" className="field-error" style={{ marginTop: 12 }}>Couldn’t update the membership. Try again.</p>}
          <div className="st-foot">
            <button type="submit" className="button button-primary" disabled={add.isPending}>
              <Plus size={16} aria-hidden="true" /> {add.isPending ? 'Adding…' : 'Add member'}
            </button>
          </div>
        </form>
      </section>

      <section className="st-panel">
        <div className="st-toolbar">
          <div className="st-nav-tabs" style={{ borderBottom: 0, marginBottom: 0 }}>
            <button
              type="button"
              className={rosterTab === 'members' ? 'is-selected' : undefined}
              onClick={() => setRosterTab('members')}
            >
              Members <span className="st-count-pill">{members.length + 1}</span>
            </button>
            <button
              type="button"
              className={rosterTab === 'invitations' ? 'is-selected' : undefined}
              onClick={() => setRosterTab('invitations')}
            >
              Invitations
            </button>
          </div>

          {rosterTab === 'members' && (
            <label className="st-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search team members"
                placeholder="Search account ID or role"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </label>
          )}
        </div>

        {rosterTab === 'invitations' ? (
          <div className="st-panel-body" style={{ borderTop: '1px solid var(--st-line)' }}>
            <Invitations userId={userId} org={organization.id} />
          </div>
        ) : roster.isPending ? (
          <div className="st-panel-body" style={{ borderTop: '1px solid var(--st-line)' }}>
            <p role="status">Loading team members…</p>
          </div>
        ) : roster.isError ? (
          <div className="st-panel-body" style={{ borderTop: '1px solid var(--st-line)' }}>
            <PageState kind="error" title="Couldn’t load the team" action={<button className="button button-outline" type="button" onClick={() => void roster.refetch()}>Try again</button>} />
          </div>
        ) : (
          <>
            <div className="st-row is-cols" aria-hidden="true">
              <span>Account ID</span>
              <span>Role</span>
              <span>Status</span>
              <span>Actions</span>
            </div>
            <div className="st-row">
              <div className="st-who">
                <span className="st-avatar" aria-hidden="true">OW</span>
                <div>
                  <code>{organization.owner_id}</code>
                  <small>{organization.owner_id === userId ? 'You · Organization owner' : 'Organization owner (protected)'}</small>
                </div>
              </div>
              <div><span className="st-tag is-purple">owner</span></div>
              <div><span className="st-state-dot">Active</span></div>
              <div className="st-row-actions">
                <span className="st-tag">Protected</span>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="st-panel-body" style={{ borderTop: '1px solid var(--st-line)', textAlign: 'center', color: 'var(--st-muted)' }}>
                {search ? 'No matching team members found.' : 'You’re currently the only person with access.'}
              </div>
            ) : (
              <ul aria-label="Team roster">
                {filtered.map((member, index) => (
                  <li className="st-row" key={member.user_id}>
                    <div className="st-who">
                      <span className={`st-avatar tint${(index + 1) % 4}`} aria-hidden="true">
                        {member.role === 'organizer' ? 'OR' : 'MB'}
                      </span>
                      <div>
                        <code>{member.user_id}</code>
                        <small>{member.role === 'organizer' ? 'Event management access' : 'Read-only member'}</small>
                      </div>
                    </div>
                    <div>
                      <span className={`st-tag ${member.role === 'organizer' ? 'is-blue' : ''}`}>{member.role}</span>
                    </div>
                    <div><span className="st-state-dot">Active</span></div>
                    <div className="st-row-actions">
                      <select
                        value={member.role}
                        aria-label={`Role for ${member.user_id}`}
                        disabled={change.isPending}
                        onChange={(event) => change.mutate({ memberId: member.user_id, role: event.target.value === 'organizer' ? 'organizer' : 'member' })}
                      >
                        <option value="member">Member</option>
                        <option value="organizer">Organizer</option>
                      </select>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={change.isPending}
                        aria-label={`Remove ${member.user_id}`}
                        onClick={() => change.mutate({ memberId: member.user_id, role: null })}
                      >
                        <X size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </>
  )
}

function Invitations({userId,org}:{userId:string;org?:string}) {
  const cache=useQueryClient()
  const queryKey=['private',userId,'invitations']
  const list=useQuery({queryKey,queryFn:async()=>{
    const {data,error}=await requireBackend().rpc('team_invitations')
    if(error) throw error
    return data
  }})
  const action=useMutation({
    mutationFn:async(input:FormData | {id:string;accept:boolean})=>{
      const client=requireBackend()
      const result=input instanceof FormData
        ? await client.rpc('invite_teammate',{p_org:org!,p_email:String(input.get('email')),p_role:String(input.get('role'))})
        : await client.rpc('resolve_invitation',{p_invite:input.id,p_accept:input.accept})
      if(result.error || !result.data) throw new Error('Invitation unavailable')
    },
    onSettled:async()=>{
      await Promise.all([queryKey,organizationKey(userId)].map(key=>cache.invalidateQueries({queryKey:key})))
    }
  })
  const rows=list.data?.filter(row=>org ? row.owned && row.organization_id===org : !row.owned)
  if(list.isError) return <p role="alert">Could not load invitations. <button onClick={()=>void list.refetch()}>Retry</button></p>
  if(!org && !rows?.length && action.isIdle) return null
  return <section className="st-panel"><div className="st-panel-body">
    <h3>{org?'Invite by email':'Team invitations'}</h3>
    {org && <form className="st-fields" onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget
      action.mutate(new FormData(form),{onSuccess:()=>form.reset()})
    }}>
      <label className="field">Teammate email<input type="email" required maxLength={254} name="email"/></label>
      <label className="field">Invitation role<select name="role"><option value="member">Member</option><option value="organizer">Organizer</option></select></label>
      <button disabled={action.isPending} className="button button-primary">Invite teammate</button>
    </form>}
    {list.isPending && <p role="status">Loading invitations…</p>}
    {org && !rows?.length && <p>No pending invitations. Invitations expire after seven days.</p>}
    {rows?.map(row=><div key={row.invite_id} style={{overflowWrap:'anywhere'}}>
      <p>{org?row.address:row.team_name} · {row.team_role} · expires {new Date(row.deadline).toLocaleString()}</p>
      {!org && <button className="button button-primary" disabled={action.isPending} onClick={()=>action.mutate({id:row.invite_id,accept:true})}>Accept invitation</button>}
      <button className="button button-outline" disabled={action.isPending} onClick={()=>action.mutate({id:row.invite_id,accept:false})}>{org?'Revoke':'Decline'}</button>
    </div>)}
    {action.isError && <p role="alert">Could not update invitations. Check the address and pending invitations.</p>}
    {action.isSuccess && <p role="status">Invitations updated.</p>}
  </div></section>
}
