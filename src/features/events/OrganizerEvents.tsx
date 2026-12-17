import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CalendarDays, MapPin, Plus, Tag } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { AccountGate } from '../auth/AccountGate'
import { listOrganizations, organizationKey } from '../organizations/organization-data'
import { AllocationSummary } from '../registrations/AllocationSummary'
import { EventFields } from './EventFields'
import {
  createEvent, EventConflict, listManagedEvents, publicEventKeys, readManagedEvent, updateEvent,
} from './event-data'
import type { ManagedEvent } from './event-data'
import { categoryLabel, eventDate, eventIdPattern } from './event-display'
import { eventFormDefaults, eventFormSchema, type EventFormFields, type EventValues } from './event-form'

type EventView = 'list' | 'create' | 'edit' | 'activity'
type ManageableOrganization = { id: string; name: string }
const listKey = (userId: string) => ['private', userId, 'managed-events'] as const

export function OrganizerEvents({ view }: { view: EventView }) {
  const { id = '' } = useParams()
  return <AccountGate>{(user) => <EventsWorkspace key={user.id} userId={user.id} view={view} id={id} />}</AccountGate>
}

function EventsWorkspace({ userId, view, id }: { userId: string; view: EventView; id: string }) {
  const organizations = useQuery({
    queryKey: organizationKey(userId),
    queryFn: () => listOrganizations(userId),
    refetchInterval: 15_000,
  })
  if (organizations.isPending) return <PageState kind="loading" title="Loading organizations…" />
  if (organizations.isError) return <PageState kind="error" title="Couldn’t load your organizations"
    action={<button type="button" className="button button-outline" onClick={() => void organizations.refetch()}>Try again</button>} />

  const manageable = organizations.data.filter(({ access }) => access === 'owner' || access === 'organizer')
  if (manageable.length === 0) {
    const existingMembership = organizations.data.length > 0
    return <PageState kind="empty" title={existingMembership ? 'Organizer access required' : 'Set up an organization to create events'}
      action={<Link className="button button-primary" to="/organizer/settings">{existingMembership ? 'Open organization settings' : 'Set up an organization'}</Link>}>
      {existingMembership ? 'Ask an organization owner to give you the organizer role.' : 'Create an organization to publish events and manage attendance.'}
    </PageState>
  }
  if (view === 'create') return <CreateEvent userId={userId} organizations={manageable} />
  if (view === 'edit' || view === 'activity') return <ManagedEventDetails key={`${id}:${view}`} userId={userId}
    organizations={manageable} id={id} activityOnly={view === 'activity'} />
  return <ManagedEventList userId={userId} organizations={manageable} />
}

function OrganizationSelect({ organizations, selected, onChange }: {
  organizations: ManageableOrganization[]
  selected: string
  onChange: (id: string) => void
}) {
  return (
    <div className="field organization-picker">
      <label htmlFor="event-organization">Organization</label>
      <select id="event-organization" value={selected} onChange={(event) => onChange(event.target.value)}>
        {organizations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>
  )
}

function ManagedEventList({ userId, organizations }: { userId: string; organizations: ManageableOrganization[] }) {
  const [params, setParams] = useSearchParams()
  const organizationId = organizations.find(({ id }) => id === params.get('organization'))?.id ?? organizations[0].id

  return (
    <>
      <div className="workspace-title">
        <div><h1>Events</h1><p>Manage your listings, follow seat activity and open check-in.</p></div>
        <Link className="button button-primary" to={`/organizer/events/new?organization=${organizationId}`}><Plus size={16} /> Create an event</Link>
      </div>
      <OrganizationSelect organizations={organizations} selected={organizationId} onChange={(id) => setParams({ organization: id })} />
      <ManagedEventRows key={organizationId} userId={userId} organizationId={organizationId} />
    </>
  )
}

function ManagedEventRows({ userId, organizationId }: { userId: string; organizationId: string }) {
  const [page, setPage] = useState(1)
  const events = useQuery({
    queryKey: [...listKey(userId), organizationId, page],
    queryFn: () => listManagedEvents(organizationId, page),
  })
  if (events.isPending) return <PageState kind="loading" title="Loading organization events…" />
  if (events.isError) return <PageState kind="error" title="Couldn’t load organization events"
    action={<button type="button" className="button button-outline" onClick={() => void events.refetch()}>Try again</button>} />

  return (
    <>
      {events.data.events.length === 0
        ? (
          <section className="panel org-empty-panel">
            <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
            <h2>{page === 1 ? 'No organization events yet' : 'No events on this page'}</h2>
            <p>Create an event to set a date, capacity limit, and start taking registrations.</p>
            <Link className="button button-primary" to={`/organizer/events/new?organization=${organizationId}`}>
              <Plus size={16} aria-hidden="true" /> Create an event
            </Link>
          </section>
        )
        : <ul className="org-events-grid" aria-label="Organization events">
          {events.data.events.map((event) => {
            const badgeClass = event.status === 'published' ? 'is-green is-live'
              : event.status === 'draft' ? 'is-amber' : 'is-gray'
            return (
              <li className="org-event-card" key={event.id}>
                <div className="org-event-photo" aria-hidden="true" />
                <div className="org-event-body">
                  <div>
                    <span className={`org-badge ${badgeClass}`}>{event.status}</span>
                  </div>
                  <h2><Link to={`/organizer/events/${event.id}/edit`}>{event.title}</Link></h2>
                  <div className="org-event-meta">
                    <span><CalendarDays size={15} aria-hidden="true" /> {eventDate(event.starts_at, event.timezone)}</span>
                    <span><MapPin size={15} aria-hidden="true" /> {event.city}</span>
                    <span><Tag size={15} aria-hidden="true" /> {categoryLabel(event.category)}</span>
                  </div>
                  <div className="org-event-footer">
                    <strong>{event.capacity} seat capacity</strong>
                    <div className="org-event-actions">
                      <Link className="text-link" to={`/organizer/events/${event.id}/edit`}>Edit event <ArrowRight size={15} aria-hidden="true" /></Link>
                      {event.status !== 'draft' && (
                        <Link className="text-link" to={`/organizer/events/${event.id}/activity`} aria-label={`Seat activity for ${event.title}`}>Seat activity</Link>
                      )}
                      {event.status === 'published' && (
                        <Link className="text-link" to={`/organizer/check-in?organization=${event.organization_id}&event=${event.id}`}
                          aria-label={`Open check-in for ${event.title}`}>Open check-in</Link>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>}
      {(page > 1 || events.data.hasMore) && <nav className="event-pager" aria-label="Organization event pages">
        <button type="button" className="button button-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button type="button" className="button button-outline" disabled={!events.data.hasMore} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </>
  )
}

function CreateEvent({ userId, organizations }: { userId: string; organizations: ManageableOrganization[] }) {
  const [params] = useSearchParams()
  const [selected, setSelected] = useState(() => params.get('organization') ?? organizations[0].id)
  const organizationId = organizations.find(({ id }) => id === selected)?.id ?? organizations[0].id
  const navigate = useNavigate()
  const cache = useQueryClient()
  const form = useForm<EventFormFields, unknown, EventValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: eventFormDefaults(),
  })
  const create = useMutation({
    mutationFn: (values: EventValues) => createEvent(organizationId, values),
    onSuccess: (event) => {
      void cache.invalidateQueries({ queryKey: listKey(userId) })
      void navigate(`/organizer/events/${event.id}/edit`, { replace: true })
    },
  })

  return (
    <>
      <Link className="text-link back-link" to={`/organizer/events?organization=${organizationId}`}><ArrowLeft size={16} /> Organization events</Link>
      <div className="workspace-title"><div><h1>Create an event</h1><p>Save a draft, then publish it when you’re ready.</p></div></div>
      <form className="panel account-panel event-editor" noValidate onSubmit={form.handleSubmit((values) => create.mutate(values))}>
        <OrganizationSelect organizations={organizations} selected={organizationId} onChange={setSelected} />
        <EventFields register={form.register} errors={form.formState.errors} disabled={create.isPending} />
        {create.isError && <p role="alert" className="field-error">Couldn’t create the draft. Check your organization access and event details.</p>}
        <button type="submit" className="button button-primary" disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Save draft'}</button>
      </form>
    </>
  )
}

function ManagedEventDetails({ userId, organizations, id, activityOnly }: {
  userId: string
  organizations: ManageableOrganization[]
  id: string
  activityOnly: boolean
}) {
  const cache = useQueryClient()
  const [notice, setNotice] = useState('')
  const key = ['private', userId, 'event-edit', id, organizations.map(({ id: organizationId }) => organizationId).sort()] as const
  const validId = eventIdPattern.test(id)
  const event = useQuery({
    queryKey: key,
    queryFn: () => readManagedEvent(id, key[4]),
    enabled: validId,
    staleTime: Infinity,
  })
  const current = event.data
  const backLink = current ? `/organizer/events?organization=${current.organization_id}` : '/organizer/events'

  return (
    <>
      <Link className="text-link back-link" to={backLink}><ArrowLeft size={16} /> Organization events</Link>
      {!validId ? <PageState kind="empty" title="Event unavailable" />
        : event.isPending ? <PageState kind="loading" title="Loading event…" />
        : event.isError ? <PageState kind="error" title="Couldn’t load the event"
          action={<button type="button" className="button button-outline" onClick={() => void event.refetch()}>Try again</button>} />
        : !current ? <PageState kind="empty" title="Event unavailable">Only the organization owner and its organizers can manage this event.</PageState>
        : activityOnly ? <>
          <div className="workspace-title"><div><h1>{current.title}</h1><p>Follow registrations, waitlist offers and seat reassignments.</p></div></div>
          <div className="account-actions">
            <Link className="button button-outline" to={`/organizer/events/${id}/edit`}>Edit event</Link>
            {current.status === 'published' && <Link className="button button-primary" to={`/organizer/check-in?organization=${current.organization_id}&event=${id}`}>Open check-in</Link>}
          </div>
          <AllocationSummary userId={userId} eventId={id} timezone={current.timezone} />
        </>
        : <><EventEditor key={current.revision} event={current}
          organizationName={organizations.find(({ id: organizationId }) => organizationId === current.organization_id)?.name ?? ''}
          notice={notice}
          onReload={() => { setNotice(''); void event.refetch() }}
          onSaved={(saved, message) => {
            setNotice(message)
            cache.setQueryData(key, saved)
            void cache.invalidateQueries({ queryKey: listKey(userId) })
            void cache.invalidateQueries({ queryKey: publicEventKeys })
            void cache.invalidateQueries({ queryKey: ['private', userId, 'seat-allocation', id] })
            void cache.invalidateQueries({ queryKey: ['private', userId, 'organizer-analytics', saved.organization_id] })
          }}
        /><AllocationSummary userId={userId} eventId={id} timezone={current.timezone} /></>}
    </>
  )
}

function EventEditor({ event, organizationName, notice, onReload, onSaved }: {
  event: ManagedEvent
  organizationName: string
  notice: string
  onReload: () => void
  onSaved: (updated: ManagedEvent, notice: string) => void
}) {
  const [confirmCancel, setConfirmCancel] = useState(false)
  const form = useForm<EventFormFields, unknown, EventValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: eventFormDefaults(event),
  })
  const draft = event.status === 'draft'
  const canceled = event.status === 'canceled'
  const dirty = form.formState.isDirty
  const save = useMutation({
    mutationFn: (values: EventValues | { status: 'published' | 'canceled' }) => updateEvent(event, values),
    onSuccess: (saved) => onSaved(saved,
      saved.status !== event.status ? saved.status === 'published' ? 'Event published.' : 'Event canceled.' : 'Changes saved.'),
  })
  const conflict = save.error instanceof EventConflict

  return (
    <>
      <div className="workspace-title">
        <div><h1>{event.title}</h1><p>{organizationName}</p></div>
        <span className={`event-status status-${event.status}`}>{event.status}</span>
      </div>
      {notice && <p className="event-notice green-text" role="status">{notice}</p>}
      {canceled && <p className="event-notice">This canceled event is retained in your workspace.</p>}
      <form className="panel account-panel event-editor" noValidate onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <EventFields register={form.register} errors={form.formState.errors} disabled={canceled || save.isPending} />
        {save.isError && <p role="alert" className="field-error">
          {conflict ? save.error.message : save.variables && 'status' in save.variables && save.variables.status === 'published'
            ? 'Couldn’t publish the event. Verify that registration closes in the future and that you have access.'
            : 'Couldn’t update the event. Check the event details and your organization access.'}
        </p>}
        {conflict && <button type="button" className="button button-outline" onClick={onReload}>Reload event and discard unsaved changes</button>}
        {!canceled && <div className="account-actions">
          <button type="submit" className="button button-primary" disabled={!dirty || save.isPending || conflict}>Save changes</button>
          {draft && <button type="button" className="button button-outline" disabled={dirty || save.isPending || conflict}
            onClick={() => save.mutate({ status: 'published' })}>Publish event</button>}
          {!draft && <Link className="button button-outline" to={`/events/${event.id}`}>View public event</Link>}
          {!draft && <Link className="button button-outline" to={`/organizer/events/${event.id}/activity`}>Seat activity</Link>}
          {event.status === 'published' && <Link className="button button-outline" to={`/organizer/check-in?organization=${event.organization_id}&event=${event.id}`}>Open check-in</Link>}
          {!confirmCancel && <button type="button" className="button button-outline" disabled={save.isPending || conflict}
            onClick={() => setConfirmCancel(true)}>Cancel event</button>}
        </div>}
        {draft && dirty && <p className="form-hint">Save your changes before publishing.</p>}
        {confirmCancel && <div className="event-cancellation">
          <p>Canceling is permanent and removes this event from public discovery. Unsaved edits will be discarded.</p>
          <div className="account-actions">
            <button type="button" className="button button-danger" disabled={save.isPending || conflict}
              onClick={() => save.mutate({ status: 'canceled' })}>Confirm cancellation</button>
            <button type="button" className="button button-outline" disabled={save.isPending}
              onClick={() => setConfirmCancel(false)}>Keep event</button>
          </div>
        </div>}
      </form>
    </>
  )
}
