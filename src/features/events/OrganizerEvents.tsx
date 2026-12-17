import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Check, Info,
  MapPin, Maximize2, Plus, Search, Tag,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm, type FieldErrors } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { AccountGate } from '../auth/AccountGate'
import { listOrganizations, organizationKey } from '../organizations/organization-data'
import { AllocationSummary } from '../registrations/AllocationSummary'
import { EventFields } from './EventFields'
import { CoverField } from './CoverField'
import { EventCover, EventDialog, EventPreviewCard } from './EventPreview'
import {
  createEvent, EventConflict, listManagedEvents, publicEventKeys, readManagedEvent, updateEvent,
} from './event-data'
import type { ManagedEvent } from './event-data'
import { categoryLabel, eventDate, eventIdPattern } from './event-display'
import { eventFormDefaults, eventFormSchema, type EventFormFields, type EventValues } from './event-form'
import './events-wizard.css'

type EventView = 'list' | 'create' | 'edit' | 'activity'
type ManageableOrganization = { id: string; name: string }
type WizardStep = 'basics' | 'schedule' | 'registration' | 'review'
type StatusFilter = 'all' | 'published' | 'draft' | 'canceled'

const listKey = (userId: string) => ['private', userId, 'managed-events'] as const

const wizardSteps: { id: WizardStep; label: string; number: number }[] = [
  { id: 'basics', label: 'Basics', number: 1 },
  { id: 'schedule', label: 'Schedule', number: 2 },
  { id: 'registration', label: 'Registration', number: 3 },
  { id: 'review', label: 'Review', number: 4 },
]

const fieldOrder: (keyof EventFormFields)[] = [
  'title', 'category', 'description', 'visibility',
  'timezone', 'starts_at', 'registration_closes_at', 'confirmation_deadline', 'venue', 'city',
  'capacity', 'offer_window_minutes',
]

const fieldStepMap: Record<keyof EventFormFields, WizardStep> = {
  cover_jpeg: 'basics',
  visibility: 'basics',
  title: 'basics',
  category: 'basics',
  description: 'basics',
  timezone: 'schedule',
  starts_at: 'schedule',
  registration_closes_at: 'schedule',
  confirmation_deadline: 'schedule',
  venue: 'schedule',
  city: 'schedule',
  capacity: 'registration',
  offer_window_minutes: 'registration',
}

const sectionFirstField: Record<Exclude<WizardStep, 'review'>, keyof EventFormFields> = {
  basics: 'title',
  schedule: 'timezone',
  registration: 'capacity',
}

function statusTagClass(status: string) {
  if (status === 'published') return 'ev-tag is-green'
  if (status === 'draft') return 'ev-tag is-amber'
  return 'ev-tag is-gray'
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

export function OrganizerEvents({ view }: { view: EventView }) {
  const { id = '' } = useParams()
  return (
    <AccountGate>
      {(user) => (
        <div className="ev-page">
          <EventsWorkspace key={user.id} userId={user.id} view={view} id={id} />
        </div>
      )}
    </AccountGate>
  )
}

function EventsWorkspace({ userId, view, id }: { userId: string; view: EventView; id: string }) {
  const organizations = useQuery({
    queryKey: organizationKey(userId),
    queryFn: () => listOrganizations(userId),
    refetchInterval: 15_000,
  })
  if (organizations.isPending) return <PageState kind="loading" title="Loading organizations…" />
  if (organizations.isError) return <PageState kind="error" title="Couldn’t load your organizations"
    action={<button type="button" className="ev-btn" onClick={() => void organizations.refetch()}>Try again</button>} />

  const manageable = organizations.data.filter(({ access }) => access === 'owner' || access === 'organizer')
  if (manageable.length === 0) {
    const existingMembership = organizations.data.length > 0
    return <PageState kind="empty" title={existingMembership ? 'Organizer access required' : 'Set up an organization to create events'}
      action={<Link className="ev-btn ev-btn-primary" to="/organizer/settings">{existingMembership ? 'Open organization settings' : 'Set up an organization'}</Link>}>
      {existingMembership ? 'Ask an organization owner to give you the organizer role.' : 'Create an organization to publish events and manage attendance.'}
    </PageState>
  }
  if (view === 'create') return <CreateEvent userId={userId} organizations={manageable} />
  if (view === 'edit' || view === 'activity') return <ManagedEventDetails key={`${id}:${view}`} userId={userId}
    organizations={manageable} id={id} activityOnly={view === 'activity'} />
  return <ManagedEventList userId={userId} organizations={manageable} />
}

function OrganizationSelect({ organizations, selected, onChange, disabled = false }: {
  organizations: ManageableOrganization[]
  selected: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  return (
    <div className="ev-field ev-org-picker">
      <label htmlFor="event-organization">Organization</label>
      <select id="event-organization" value={selected} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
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
      <div className="ev-title-row">
        <div className="ev-title-group">
          <h1>Events</h1>
          <p>Create listings, manage schedules and capacity, follow seat activity, and open check-in.</p>
        </div>
        <div className="ev-title-actions">
          <Link className="ev-btn ev-btn-primary" to={`/organizer/events/new?organization=${organizationId}`}>
            <Plus size={16} aria-hidden="true" /> Create an event
          </Link>
        </div>
      </div>
      <ManagedEventRows
        key={organizationId}
        userId={userId}
        organizations={organizations}
        organizationId={organizationId}
        onSelectOrganization={(id) => setParams({ organization: id })}
      />
    </>
  )
}

function ManagedEventRows({ userId, organizations, organizationId, onSelectOrganization }: {
  userId: string
  organizations: ManageableOrganization[]
  organizationId: string
  onSelectOrganization: (id: string) => void
}) {
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const events = useQuery({
    queryKey: [...listKey(userId), organizationId, page],
    queryFn: () => listManagedEvents(organizationId, page),
  })

  const loadedEvents = events.data?.events ?? []
  const normalizedQuery = query.trim().toLowerCase()
  const counts: Record<StatusFilter, number> = {
    all: loadedEvents.length,
    published: loadedEvents.filter((event) => event.status === 'published').length,
    draft: loadedEvents.filter((event) => event.status === 'draft').length,
    canceled: loadedEvents.filter((event) => event.status === 'canceled').length,
  }
  const filtered = loadedEvents.filter((event) => {
    if (statusFilter !== 'all' && event.status !== statusFilter) return false
    if (!normalizedQuery) return true
    return `${event.title} ${event.venue} ${event.city} ${categoryLabel(event.category)}`.toLowerCase().includes(normalizedQuery)
  })
  const paginated = Boolean(events.data && (page > 1 || events.data.hasMore))

  return (
    <>
      <div className="ev-toolbar">
        <OrganizationSelect organizations={organizations} selected={organizationId} onChange={onSelectOrganization} />
        <div className="ev-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search events on this page"
            placeholder="Search title, venue, or city"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {events.isPending ? <PageState kind="loading" title="Loading organization events…" />
        : events.isError ? <PageState kind="error" title="Couldn’t load organization events"
          action={<button type="button" className="ev-btn" onClick={() => void events.refetch()}>Try again</button>} />
          : (
            <>
              {loadedEvents.length > 0 && (
                <>
                  <div className="ev-filters" role="group" aria-label="Filter events by status">
                    {([
                      ['all', 'All'],
                      ['published', 'Published'],
                      ['draft', 'Drafts'],
                      ['canceled', 'Canceled'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className="ev-filter-tab"
                        aria-pressed={statusFilter === key}
                        onClick={() => setStatusFilter(key)}
                      >
                        {label}
                        <span className="ev-filter-count">{counts[key]}</span>
                      </button>
                    ))}
                  </div>
                  {paginated && (
                    <p className="ev-scope-note">Search and status tabs filter the events loaded on page {page} only.</p>
                  )}
                </>
              )}

              {loadedEvents.length === 0 ? (
                <section className="ev-empty">
                  <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
                  <h2>{page === 1 ? 'No organization events yet' : 'No events on this page'}</h2>
                  <p>Create an event to set a schedule, capacity limit, and start accepting registrations.</p>
                  <Link className="ev-btn ev-btn-primary" to={`/organizer/events/new?organization=${organizationId}`}>
                    <Plus size={16} aria-hidden="true" /> Create an event
                  </Link>
                </section>
              ) : filtered.length === 0 ? (
                <section className="ev-empty">
                  <h2>No matching events on this page</h2>
                  <p>Try clearing the search or choosing another status filter.</p>
                  <button
                    type="button"
                    className="ev-btn"
                    onClick={() => { setStatusFilter('all'); setQuery('') }}
                  >
                    Show all on this page
                  </button>
                </section>
              ) : (
                <ul className="ev-grid" aria-label="Organization events">
                  {filtered.map((event) => (
                    <li className="ev-tile" key={event.id}>
                      <EventCover image={event.cover_jpeg} category={event.category} instant={event.starts_at} timezone={event.timezone} />
                      <div className="ev-tile-body">
                        <div className="ev-tile-head">
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className={statusTagClass(event.status)}>
                              {event.status === 'published' && <span className="ev-live-dot" aria-hidden="true" />}
                              {event.status}
                            </span>
                            {event.status === 'published' && event.registration_paused && (
                              <span className="ev-tag is-amber">Paused</span>
                            )}
                          </div>
                          <span className="ev-tag is-gray">{categoryLabel(event.category)}</span>
                        </div>
                        <h2><Link to={`/organizer/events/${event.id}/edit`}>{event.title}</Link></h2>
                        <div className="ev-meta-row">
                          <CalendarDays size={15} aria-hidden="true" />
                          <span>{eventDate(event.starts_at, event.timezone)}</span>
                        </div>
                        <div className="ev-meta-row">
                          <MapPin size={15} aria-hidden="true" />
                          <span>{event.venue}, {event.city}</span>
                        </div>
                        <p className="ev-tile-cap">{event.capacity.toLocaleString('en-IN')} seat capacity</p>
                        <div className="ev-tile-actions">
                          <Link className="ev-btn" to={`/organizer/events/${event.id}/edit`}>
                            {event.status === 'draft' ? 'Continue draft' : 'Manage event'}
                            <ArrowRight size={15} aria-hidden="true" />
                          </Link>
                          {event.status !== 'draft' && (
                            <div className="ev-tile-subactions">
                              <Link className="ev-text-btn" to={`/organizer/events/${event.id}/activity`}
                                aria-label={`Seat activity for ${event.title}`}>
                                Seat activity
                              </Link>
                              {event.status === 'published' && (
                                <Link className="ev-text-btn" to={`/organizer/check-in?organization=${event.organization_id}&event=${event.id}`}
                                  aria-label={`Open check-in for ${event.title}`}>
                                  Open check-in
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {paginated && (
                <nav className="ev-pager" aria-label="Organization event pages">
                  <button type="button" className="ev-btn ev-btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                  <span>Page {page}</span>
                  <button type="button" className="ev-btn ev-btn-sm" disabled={!events.data.hasMore} onClick={() => setPage(page + 1)}>Next</button>
                </nav>
              )}
            </>
          )}
    </>
  )
}

function CreateEvent({ userId, organizations }: { userId: string; organizations: ManageableOrganization[] }) {
  const [params] = useSearchParams()
  const [selected, setSelected] = useState(() => params.get('organization') ?? organizations[0].id)
  const organizationId = organizations.find(({ id }) => id === selected)?.id ?? organizations[0].id
  const organizationName = organizations.find(({ id }) => id === organizationId)?.name ?? ''
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [initialValues] = useState(() => eventFormDefaults())
  const [preview, setPreview] = useState<EventFormFields>(initialValues)
  const [activeStep, setActiveStep] = useState<WizardStep>('basics')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const expandButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLAnchorElement | null>(null)

  const form = useForm<EventFormFields, unknown, EventValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: initialValues,
  })

  const create = useMutation({
    mutationFn: (values: EventValues) => createEvent(organizationId, values),
    onSuccess: (event) => {
      void cache.invalidateQueries({ queryKey: listKey(userId) })
      void navigate(`/organizer/events/${event.id}/edit`, { replace: true })
    },
  })

  const backLink = `/organizer/events?organization=${organizationId}`
  const [processing,setProcessing]=useState(false)
  const dirty = form.formState.isDirty || processing

  function jumpToStep(step: WizardStep, focusField = false) {
    setActiveStep(step)
    document.getElementById(`ev-create-${step}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
    if (focusField && step !== 'review') {
      const id = `event-${sectionFirstField[step]}`
      requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))
    }
  }

  function handleInvalid(errors: FieldErrors<EventFormFields>) {
    const first = fieldOrder.find((field) => Boolean(errors[field]))
    if (!first) return
    const step = fieldStepMap[first]
    setActiveStep(step)
    document.getElementById(`ev-create-${step}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
    requestAnimationFrame(() => document.getElementById(`event-${first}`)?.focus({ preventScroll: true }))
  }

  function handleFieldChange(name: keyof EventFormFields, value: string | number) {
    setPreview((current) => ({ ...current, [name]: value }))
  }

  return (
    <>
      <div className="ev-topbar">
        <Link
          ref={backButtonRef}
          className="ev-back-link"
          to={backLink}
          onClick={(event) => {
            if (!dirty) return
            event.preventDefault()
            setConfirmLeave(true)
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Organization events
        </Link>
      </div>

      <div className="ev-title-row">
        <div className="ev-title-group">
          <div className="ev-title-line">
            <h1>Create an event</h1>
            <span className="ev-tag is-amber">Draft</span>
          </div>
          <p>Drafts stay private to your organization until you publish them from the event editor.</p>
        </div>
      </div>

      <WizardStepper
        activeStep={activeStep}
        values={preview}
        errors={form.formState.errors}
        published={false}
        onSelect={(step) => jumpToStep(step, true)}
      />

      <div className="ev-split">
        <form
          className="ev-form-stack"
          noValidate
          onSubmit={processing ? e=>e.preventDefault() : form.handleSubmit((values) => create.mutate(values), handleInvalid)}
        >
          <section
            id="ev-create-basics"
            className={`ev-card ${activeStep === 'basics' ? 'is-active' : ''}`}
            aria-labelledby="ev-step-basics"
            onFocusCapture={() => setActiveStep('basics')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-step-basics">Event basics</h2>
                <p>Tell attendees what you are planning.</p>
              </div>
              <span className="ev-step-pill">Step 1 of 4</span>
            </div>
            <div className="ev-fieldset" style={{ marginBottom: 18 }}>
              <OrganizationSelect
                organizations={organizations}
                selected={organizationId}
                disabled={create.isPending}
                onChange={setSelected}
              />
            </div>
            <EventFields
              register={form.register}
              errors={form.formState.errors}
              disabled={create.isPending}
              section="basics"
              onFieldChange={handleFieldChange}
            />
            <CoverField value={preview.cover_jpeg} busy={processing} setBusy={setProcessing} disabled={create.isPending}
              change={value=>{form.setValue('cover_jpeg',value,{shouldDirty:true});handleFieldChange('cover_jpeg',value)}} />
            <div className="ev-note" style={{ marginTop: 18 }}>
              <Info size={17} aria-hidden="true" />
              <p>
                <strong>Visibility &amp; cover artwork:</strong> Public events appear in discovery.
                Anyone with an unlisted link can view and share the event.
              </p>
            </div>
            <div className="ev-card-foot">
              <span className="ev-hint">All steps stay open so you can fill them in any order.</span>
              <button type="button" className="ev-btn ev-btn-primary ev-btn-sm" onClick={() => jumpToStep('schedule', true)}>
                Next: Schedule <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            id="ev-create-schedule"
            className={`ev-card ${activeStep === 'schedule' ? 'is-active' : ''}`}
            aria-labelledby="ev-step-schedule"
            onFocusCapture={() => setActiveStep('schedule')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-step-schedule">Date and location</h2>
                <p>Set the event time zone, deadlines, and venue.</p>
              </div>
              <span className="ev-step-pill">Step 2 of 4</span>
            </div>
            <EventFields
              register={form.register}
              errors={form.formState.errors}
              disabled={create.isPending}
              section="schedule"
              onFieldChange={handleFieldChange}
            />
            <div className="ev-note" style={{ marginTop: 18 }}>
              <Info size={17} aria-hidden="true" />
              <p>
                <strong>Schedule fields:</strong> Events store one start instant, registration close, and confirmation deadline
                (registration must close by confirmation, which must precede the start). End times and online-only flags are not stored yet.
              </p>
            </div>
            <div className="ev-card-foot">
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('basics', true)}>
                <ArrowLeft size={15} aria-hidden="true" /> Basics
              </button>
              <button type="button" className="ev-btn ev-btn-primary ev-btn-sm" onClick={() => jumpToStep('registration', true)}>
                Next: Registration <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            id="ev-create-registration"
            className={`ev-card ${activeStep === 'registration' ? 'is-active' : ''}`}
            aria-labelledby="ev-step-registration"
            onFocusCapture={() => setActiveStep('registration')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-step-registration">Registration settings</h2>
                <p>Choose venue capacity and review automatic seat recovery behavior.</p>
              </div>
              <span className="ev-step-pill">Step 3 of 4</span>
            </div>
            <EventFields
              register={form.register}
              errors={form.formState.errors}
              disabled={create.isPending}
              section="registration"
              onFieldChange={handleFieldChange}
            />
            <div className="ev-note" style={{ marginTop: 18 }}>
              <Info size={17} aria-hidden="true" />
              <p>
                <strong>Automatic waitlist &amp; QR check-in:</strong> SeatRelay automatically enables a FIFO waitlist,
                timed seat offers using your chosen offer window (capped by the confirmation deadline), and QR check-in.
                Waitlist toggles, paid tickets, and assigned seating are not configurable yet.
              </p>
            </div>
            <div className="ev-card-foot">
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('schedule', true)}>
                <ArrowLeft size={15} aria-hidden="true" /> Schedule
              </button>
              <button type="button" className="ev-btn ev-btn-primary ev-btn-sm" onClick={() => jumpToStep('review')}>
                Review draft <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            id="ev-create-review"
            className={`ev-card ${activeStep === 'review' ? 'is-active' : ''}`}
            aria-labelledby="ev-step-review"
            onFocusCapture={() => setActiveStep('review')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-step-review">Review your draft</h2>
                <p>Save a private draft now, then publish once details are confirmed.</p>
              </div>
              <span className="ev-step-pill">Step 4 of 4</span>
            </div>
            <ReviewSummary values={preview} organizationName={organizationName} onEdit={(step) => jumpToStep(step, true)} />
            {create.isError && (
              <p role="alert" className="ev-notice is-error" style={{ marginTop: 16 }}>
                Couldn’t create the draft. Check your organization access and event details.
              </p>
            )}
            <div className="ev-submit-bar">
              <button type="submit" className="ev-btn ev-btn-primary" disabled={create.isPending}>
                {create.isPending ? 'Saving…' : 'Save draft'}
              </button>
              <span className="ev-hint">Drafts stay private to {organizationName || 'your organization'}.</span>
            </div>
          </section>
        </form>

        <aside className="ev-preview-aside" aria-label="Live attendee card preview">
          <div className="ev-preview-head">
            <b>Attendee preview</b>
            <button
              ref={expandButtonRef}
              type="button"
              className="ev-text-btn"
              onClick={() => setPreviewOpen(true)}
            >
              <Maximize2 size={14} aria-hidden="true" /> Expand
            </button>
          </div>
          <EventPreviewCard values={preview} organizationName={organizationName} />
          <p className="ev-preview-footnote">
            Updates as you type.
          </p>
        </aside>
      </div>

      {previewOpen && (
        <EventDialog
          title="Attendee listing preview"
          returnFocusRef={expandButtonRef}
          onClose={() => setPreviewOpen(false)}
          footer={<button type="button" className="ev-btn ev-btn-primary" onClick={() => setPreviewOpen(false)}>Close preview</button>}
        >
          <p>How this event will appear once published.</p>
          <EventPreviewCard values={preview} organizationName={organizationName} expanded />
        </EventDialog>
      )}

      {confirmLeave && (
        <EventDialog
          title="Discard unsaved changes?"
          returnFocusRef={backButtonRef}
          onClose={() => setConfirmLeave(false)}
          footer={
            <>
              <button type="button" className="ev-btn" onClick={() => setConfirmLeave(false)}>Keep editing</button>
              <button type="button" className="ev-btn ev-btn-danger-solid" onClick={() => void navigate(backLink)}>Discard changes</button>
            </>
          }
        >
          <p>You have unsaved edits for this draft. Leaving now will discard them without creating an event.</p>
        </EventDialog>
      )}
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
  const [activityPreviewOpen, setActivityPreviewOpen] = useState(false)
  const previewBtnRef = useRef<HTMLButtonElement | null>(null)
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
  const organizationName = current
    ? organizations.find(({ id: organizationId }) => organizationId === current.organization_id)?.name ?? ''
    : ''

  if (!validId) {
    return (
      <>
        <div className="ev-topbar">
          <Link className="ev-back-link" to={backLink}><ArrowLeft size={16} aria-hidden="true" /> Organization events</Link>
        </div>
        <PageState kind="empty" title="Event unavailable" />
      </>
    )
  }
  if (event.isPending) {
    return (
      <>
        <div className="ev-topbar">
          <Link className="ev-back-link" to={backLink}><ArrowLeft size={16} aria-hidden="true" /> Organization events</Link>
        </div>
        <PageState kind="loading" title="Loading event…" />
      </>
    )
  }
  if (event.isError) {
    return (
      <>
        <div className="ev-topbar">
          <Link className="ev-back-link" to={backLink}><ArrowLeft size={16} aria-hidden="true" /> Organization events</Link>
        </div>
        <PageState kind="error" title="Couldn’t load the event"
          action={<button type="button" className="ev-btn" onClick={() => void event.refetch()}>Try again</button>} />
      </>
    )
  }
  if (!current) {
    return (
      <>
        <div className="ev-topbar">
          <Link className="ev-back-link" to={backLink}><ArrowLeft size={16} aria-hidden="true" /> Organization events</Link>
        </div>
        <PageState kind="empty" title="Event unavailable">Only the organization owner and its organizers can manage this event.</PageState>
      </>
    )
  }

  if (activityOnly) {
    return (
      <>
        <div className="ev-topbar">
          <Link className="ev-back-link" to={backLink}><ArrowLeft size={16} aria-hidden="true" /> Organization events</Link>
        </div>

        <section className="ev-hero">
          <EventCover image={current.cover_jpeg} category={current.category} instant={current.starts_at} timezone={current.timezone} />
          <div className="ev-hero-body">
            <div className="ev-title-line">
              <span className={statusTagClass(current.status)}>
                {current.status === 'published' && <span className="ev-live-dot" aria-hidden="true" />}
                {current.status}
              </span>
              {current.status === 'published' && current.registration_paused && (
                <span className="ev-tag is-amber">Registration paused</span>
              )}
              <span className="ev-tag is-gray">{categoryLabel(current.category)}</span>
            </div>
            <h1>{current.title}</h1>
            <div className="ev-meta-row">
              <CalendarDays size={16} aria-hidden="true" />
              <span>{eventDate(current.starts_at, current.timezone)} ({current.timezone})</span>
            </div>
            <div className="ev-meta-row">
              <MapPin size={16} aria-hidden="true" />
              <span>{current.venue}, {current.city}</span>
            </div>
            <div className="ev-meta-row">
              <Tag size={16} aria-hidden="true" />
              <span>{current.capacity.toLocaleString('en-IN')} seat capacity · {organizationName}</span>
            </div>
            <div className="ev-hero-actions">
              <Link className="ev-btn ev-btn-primary" to={`/organizer/events/${id}/edit`}>Edit event</Link>
              {current.status === 'published' && (
                <Link className="ev-btn" to={`/organizer/check-in?organization=${current.organization_id}&event=${id}`}>Open check-in</Link>
              )}
              {current.status !== 'draft' && (
                <Link className="ev-btn" to={`/events/${id}`}>View public event</Link>
              )}
              <button ref={previewBtnRef} type="button" className="ev-btn" onClick={() => setActivityPreviewOpen(true)}>
                <Maximize2 size={15} aria-hidden="true" /> Preview
              </button>
            </div>
          </div>
        </section>

        <AllocationSummary userId={userId} eventId={id} timezone={current.timezone} />

        {activityPreviewOpen && (
          <EventDialog
            title="Attendee listing preview"
            returnFocusRef={previewBtnRef}
            onClose={() => setActivityPreviewOpen(false)}
            footer={<button type="button" className="ev-btn ev-btn-primary" onClick={() => setActivityPreviewOpen(false)}>Close preview</button>}
          >
            <EventPreviewCard values={eventFormDefaults(current)} organizationName={organizationName} paused={current.registration_paused} expanded />
          </EventDialog>
        )}
      </>
    )
  }

  return (
    <>
      <EventEditor
        key={current.revision}
        event={current}
        backLink={backLink}
        organizationName={organizationName}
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
      />
      <AllocationSummary userId={userId} eventId={id} timezone={current.timezone} />
    </>
  )
}

function EventEditor({ event, backLink, organizationName, notice, onReload, onSaved }: {
  event: ManagedEvent
  backLink: string
  organizationName: string
  notice: string
  onReload: () => void
  onSaved: (updated: ManagedEvent, notice: string) => void
}) {
  const navigate = useNavigate()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [activeStep, setActiveStep] = useState<WizardStep>('basics')
  const [defaults] = useState(() => eventFormDefaults(event))
  const [preview, setPreview] = useState<EventFormFields>(defaults)
  const expandButtonRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLAnchorElement | null>(null)

  const form = useForm<EventFormFields, unknown, EventValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: defaults,
  })

  const draft = event.status === 'draft'
  const canceled = event.status === 'canceled'
  const [processing,setProcessing]=useState(false)
  const dirty = form.formState.isDirty || processing
  const save = useMutation({
    mutationFn: (values: EventValues | { status: 'published' | 'canceled' } | { registration_paused: boolean }) => updateEvent(event, values),
    onSuccess: (saved) => onSaved(
      saved,
      saved.status !== event.status
        ? saved.status === 'published' ? 'Event published.' : 'Event canceled.'
        : saved.registration_paused !== event.registration_paused
          ? saved.registration_paused ? 'Registration paused.' : 'Registration resumed.'
          : 'Changes saved.',
    ),
  })
  const conflictError = save.error instanceof EventConflict ? save.error : null
  const conflict = Boolean(conflictError)

  function jumpToStep(step: WizardStep, focusField = false) {
    setActiveStep(step)
    document.getElementById(`ev-edit-card-${step}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
    if (focusField && step !== 'review') {
      const id = `event-${sectionFirstField[step]}`
      requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))
    }
  }

  function handleInvalid(errors: FieldErrors<EventFormFields>) {
    const first = fieldOrder.find((field) => Boolean(errors[field]))
    if (!first) return
    const step = fieldStepMap[first]
    setActiveStep(step)
    document.getElementById(`ev-edit-card-${step}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
    requestAnimationFrame(() => document.getElementById(`event-${first}`)?.focus({ preventScroll: true }))
  }

  function handleFieldChange(name: keyof EventFormFields, value: string | number) {
    setPreview((current) => ({ ...current, [name]: value }))
  }

  return (
    <>
      <div className="ev-topbar">
        <Link
          ref={backButtonRef}
          className="ev-back-link"
          to={backLink}
          onClick={(clickEvent) => {
            if (!dirty) return
            clickEvent.preventDefault()
            setConfirmLeave(true)
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Organization events
        </Link>
      </div>

      {notice && <p className="ev-notice is-green" role="status">{notice}</p>}
      {canceled && <p className="ev-notice">This canceled event is retained in your workspace.</p>}

      {conflictError && (
        <div className="ev-conflict-box" role="alert">
          <p>{conflictError.message}</p>
          <button type="button" className="ev-btn ev-btn-sm" onClick={onReload}>Reload event and discard unsaved changes</button>
        </div>
      )}

      <section className="ev-hero">
        <EventCover image={event.cover_jpeg} category={event.category} instant={event.starts_at} timezone={event.timezone} />
        <div className="ev-hero-body">
          <div className="ev-title-line">
            <span className={statusTagClass(event.status)}>
              {event.status === 'published' && <span className="ev-live-dot" aria-hidden="true" />}
              {event.status}
            </span>
            {event.status === 'published' && event.registration_paused && (
              <span className="ev-tag is-amber">Registration paused</span>
            )}
            <span className="ev-tag is-gray">{categoryLabel(event.category)}</span>
          </div>
          <h1>{event.title}</h1>
          <div className="ev-meta-row">
            <CalendarDays size={16} aria-hidden="true" />
            <span>{eventDate(event.starts_at, event.timezone)} ({event.timezone})</span>
          </div>
          <div className="ev-meta-row">
            <MapPin size={16} aria-hidden="true" />
            <span>{event.venue}, {event.city} · {event.capacity.toLocaleString('en-IN')} seat capacity</span>
          </div>
          <div className="ev-meta-row">
            <Building2 size={16} aria-hidden="true" />
            <span>{organizationName || 'Organization'}</span>
          </div>
          <div className="ev-hero-actions">
            {!draft && <Link className="ev-btn" to={`/events/${event.id}`}>View public event</Link>}
            {!draft && <Link className="ev-btn" to={`/organizer/events/${event.id}/activity`}>Seat activity</Link>}
            {event.status === 'published' && (
              <Link className="ev-btn ev-btn-primary" to={`/organizer/check-in?organization=${event.organization_id}&event=${event.id}`}>
                Open check-in
              </Link>
            )}
          </div>
        </div>
      </section>

      <WizardStepper
        activeStep={activeStep}
        values={preview}
        errors={form.formState.errors}
        published={event.status === 'published'}
        onSelect={(step) => jumpToStep(step, true)}
      />

      <div className="ev-split">
        <form
          className="ev-form-stack"
          noValidate
          onSubmit={processing ? e=>e.preventDefault() : form.handleSubmit((values) => save.mutate(values), handleInvalid)}
        >
          <section
            id="ev-edit-card-basics"
            className={`ev-card ${activeStep === 'basics' ? 'is-active' : ''}`}
            aria-labelledby="ev-edit-basics"
            onFocusCapture={() => setActiveStep('basics')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-edit-basics">Event basics</h2>
                <p>Update listing copy and category without changing publication status.</p>
              </div>
              <span className="ev-step-pill">Step 1 of 4</span>
            </div>
            <div className="ev-org-chip" style={{ marginBottom: 18 }}>
              <span className="ev-org-chip-icon" aria-hidden="true"><Building2 size={18} /></span>
              <div>
                <strong>{organizationName || 'Hosting organization'}</strong>
                <small>Hosting organization</small>
              </div>
            </div>
            <EventFields
              register={form.register}
              errors={form.formState.errors}
              disabled={canceled || save.isPending}
              section="basics"
              onFieldChange={handleFieldChange}
            />
            <CoverField value={preview.cover_jpeg} busy={processing} setBusy={setProcessing} disabled={canceled||save.isPending}
              change={value=>{form.setValue('cover_jpeg',value,{shouldDirty:true});handleFieldChange('cover_jpeg',value)}} />
            <div className="ev-card-foot">
              <span className="ev-hint">Unlisted links can be shared by anyone.</span>
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('schedule', true)}>
                Next: Schedule <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            id="ev-edit-card-schedule"
            className={`ev-card ${activeStep === 'schedule' ? 'is-active' : ''}`}
            aria-labelledby="ev-edit-schedule"
            onFocusCapture={() => setActiveStep('schedule')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-edit-schedule">Date and location</h2>
                <p>Dates are interpreted in the named IANA event time zone.</p>
              </div>
              <span className="ev-step-pill">Step 2 of 4</span>
            </div>
            <EventFields
              register={form.register}
              errors={form.formState.errors}
              disabled={canceled || save.isPending}
              section="schedule"
              onFieldChange={handleFieldChange}
            />
            <div className="ev-card-foot">
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('basics', true)}>
                <ArrowLeft size={15} aria-hidden="true" /> Basics
              </button>
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('registration', true)}>
                Next: Registration <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            id="ev-edit-card-registration"
            className={`ev-card ${activeStep === 'registration' ? 'is-active' : ''}`}
            aria-labelledby="ev-edit-registration"
            onFocusCapture={() => setActiveStep('registration')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-edit-registration">Registration settings</h2>
                <p>The server prevents reducing capacity below active confirmed seats and open holds.</p>
              </div>
              <span className="ev-step-pill">Step 3 of 4</span>
            </div>
            <EventFields
              register={form.register}
              errors={form.formState.errors}
              disabled={canceled || save.isPending}
              section="registration"
              onFieldChange={handleFieldChange}
            />
            <div className="ev-note" style={{ marginTop: 18 }}>
              <Info size={17} aria-hidden="true" />
              <p>
                FIFO waitlist, timed seat offers (using your offer window, capped by the confirmation deadline), and QR check-in are always enabled for published events.
                Updating the offer window applies to future offers; active offers keep their existing deadline.
              </p>
            </div>
            <div className="ev-card-foot">
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('schedule', true)}>
                <ArrowLeft size={15} aria-hidden="true" /> Schedule
              </button>
              <button type="button" className="ev-btn ev-btn-sm" onClick={() => jumpToStep('review')}>
                Review changes <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            id="ev-edit-card-review"
            className={`ev-card ${activeStep === 'review' ? 'is-active' : ''}`}
            aria-labelledby="ev-edit-review"
            onFocusCapture={() => setActiveStep('review')}
          >
            <div className="ev-card-head">
              <div>
                <h2 id="ev-edit-review">Review &amp; save</h2>
                <p>
                  {draft
                    ? 'Save edits first, then publish to make the event link available.'
                    : 'Saving updates preserves this event’s current publication status.'}
                </p>
              </div>
              <span className="ev-step-pill">Step 4 of 4</span>
            </div>
            <ReviewSummary values={preview} organizationName={organizationName} onEdit={(step) => jumpToStep(step, true)} />
            {save.isError && !conflict && (
              <p role="alert" className="ev-notice is-error" style={{ marginTop: 16 }}>
                {save.variables && 'status' in save.variables && save.variables.status === 'published'
                  ? 'Couldn’t publish the event. Verify that registration closes in the future and that you have access.'
                  : 'Couldn’t update the event. Check the event details and your organization access.'}
              </p>
            )}
            {!canceled && (
              <div className="ev-submit-bar">
                <button type="submit" className="ev-btn ev-btn-primary" disabled={!dirty || save.isPending || conflict}>
                  {save.isPending && !(save.variables && 'status' in save.variables) ? 'Saving…' : 'Save changes'}
                </button>
                {draft && (
                  <button
                    type="button"
                    className="ev-btn"
                    disabled={dirty || save.isPending || conflict}
                    onClick={() => save.mutate({ status: 'published' })}
                  >
                    Publish event
                  </button>
                )}
                {draft && dirty && <span className="ev-hint">Save your changes before publishing.</span>}
              </div>
            )}
          </section>

          {!canceled && (
            <section className="ev-card" aria-labelledby="ev-reg-controls">
              <div className="ev-card-head" style={{ marginBottom: 16 }}>
                <div>
                  <h2 id="ev-reg-controls">Registration</h2>
                  <p>Lifecycle actions supported by the current backend.</p>
                </div>
              </div>
              {event.status === 'published' && (
                <div className="ev-control-row">
                  <div className="ev-control-copy">
                    <strong>{event.registration_paused ? 'Registration is paused' : 'Pause registration'}</strong>
                    <p>
                      {event.registration_paused
                        ? 'New sign-ups are blocked on Discover events. Existing bookings, waitlisted offers, QR tickets, and check-in remain active.'
                        : 'Temporarily stop new sign-ups without canceling the event. Existing bookings, waitlisted offers, QR tickets, and check-in stay active.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ev-btn"
                    disabled={save.isPending || conflict}
                    onClick={() => save.mutate({ registration_paused: !event.registration_paused })}
                  >
                    {event.registration_paused ? 'Resume registration' : 'Pause registration'}
                  </button>
                </div>
              )}
              {draft && (
                <div className="ev-control-row">
                  <div className="ev-control-copy">
                    <strong>Pause &amp; resume registration</strong>
                    <p>Available once this event is published.</p>
                  </div>
                  <span className="ev-tag is-gray">Draft</span>
                </div>
              )}
              <div className="ev-control-row">
                <div className="ev-control-copy">
                  <strong>Cancel event</strong>
                  <p>Permanently closes registration and removes this event from public discovery.</p>
                </div>
                {!confirmCancel && (
                  <button
                    type="button"
                    className="ev-btn ev-btn-danger"
                    disabled={save.isPending || conflict}
                    onClick={() => setConfirmCancel(true)}
                  >
                    Cancel event
                  </button>
                )}
              </div>
              {confirmCancel && (
                <div className="ev-cancel-box">
                  <p>
                    Cancel <strong>{event.title}</strong>? Canceling is permanent and removes this event from public discovery.
                    Unsaved edits will be discarded. Any attendee notifications or external refunds must be handled separately.
                  </p>
                  <div className="ev-cancel-actions">
                    <button
                      type="button"
                      className="ev-btn ev-btn-danger-solid"
                      disabled={save.isPending || conflict}
                      onClick={() => save.mutate({ status: 'canceled' })}
                    >
                      Confirm cancellation
                    </button>
                    <button
                      type="button"
                      className="ev-btn"
                      disabled={save.isPending}
                      onClick={() => setConfirmCancel(false)}
                    >
                      Keep event
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </form>

        <aside className="ev-preview-aside" aria-label="Live attendee card preview">
          <div className="ev-preview-head">
            <b>Attendee preview</b>
            <button
              ref={expandButtonRef}
              type="button"
              className="ev-text-btn"
              onClick={() => setPreviewOpen(true)}
            >
              <Maximize2 size={14} aria-hidden="true" /> Expand
            </button>
          </div>
          <EventPreviewCard values={preview} organizationName={organizationName} paused={event.registration_paused} />
          <p className="ev-preview-footnote">
            Reflects unsaved edits live. Save changes to update the stored event record.
          </p>
        </aside>
      </div>

      {previewOpen && (
        <EventDialog
          title="Attendee listing preview"
          returnFocusRef={expandButtonRef}
          onClose={() => setPreviewOpen(false)}
          footer={<button type="button" className="ev-btn ev-btn-primary" onClick={() => setPreviewOpen(false)}>Close preview</button>}
        >
          <p>Live preview of how this listing appears to attendees.</p>
          <EventPreviewCard values={preview} organizationName={organizationName} paused={event.registration_paused} expanded />
        </EventDialog>
      )}

      {confirmLeave && (
        <EventDialog
          title="Discard unsaved changes?"
          returnFocusRef={backButtonRef}
          onClose={() => setConfirmLeave(false)}
          footer={
            <>
              <button type="button" className="ev-btn" onClick={() => setConfirmLeave(false)}>Keep editing</button>
              <button type="button" className="ev-btn ev-btn-danger-solid" onClick={() => void navigate(backLink)}>Discard changes</button>
            </>
          }
        >
          <p>You have unsaved edits for <strong>{event.title}</strong>. Leaving now keeps the last saved version intact.</p>
        </EventDialog>
      )}
    </>
  )
}

function WizardStepper({ activeStep, values, errors, published, onSelect }: {
  activeStep: WizardStep
  values: EventFormFields
  errors: FieldErrors<EventFormFields>
  published: boolean
  onSelect: (step: WizardStep) => void
}) {
  function stateOf(step: WizardStep): 'current' | 'invalid' | 'done' | 'idle' {
    if (step === 'basics') {
      if (errors.title || errors.category || errors.description) return 'invalid'
      if (activeStep === step) return 'current'
      return values.title.trim() && values.description.trim() ? 'done' : 'idle'
    }
    if (step === 'schedule') {
      if (errors.timezone || errors.starts_at || errors.registration_closes_at || errors.confirmation_deadline || errors.venue || errors.city) {
        return 'invalid'
      }
      if (activeStep === step) return 'current'
      return values.timezone.trim() && values.starts_at && values.registration_closes_at && values.confirmation_deadline && values.venue.trim() && values.city.trim()
        ? 'done' : 'idle'
    }
    if (step === 'registration') {
      if (errors.capacity || errors.offer_window_minutes) return 'invalid'
      if (activeStep === step) return 'current'
      return Number.isInteger(values.capacity) && values.capacity >= 1 && values.capacity <= 100_000
        && Number.isInteger(values.offer_window_minutes) && values.offer_window_minutes >= 1 && values.offer_window_minutes <= 1440
        ? 'done' : 'idle'
    }
    if (activeStep === step) return 'current'
    return published ? 'done' : 'idle'
  }

  return (
    <nav aria-label="Event setup steps">
      <ol className="ev-stepper">
        {wizardSteps.map((step, index) => {
          const state = stateOf(step.id)
          const done = state === 'done'
          return (
            <li key={step.id} style={{ display: 'contents' }}>
              {index > 0 && <span className={`ev-stepper-line ${stateOf(wizardSteps[index - 1].id) === 'done' ? 'is-done' : ''}`} aria-hidden="true" />}
              <button
                type="button"
                className={`ev-step-btn ${done ? 'is-done' : state === 'invalid' ? 'is-invalid' : ''}`}
                aria-current={activeStep === step.id ? 'step' : undefined}
                onClick={() => onSelect(step.id)}
              >
                <span className="ev-step-num" aria-hidden="true">
                  {done ? <Check size={15} strokeWidth={2.6} /> : step.number}
                </span>
                <span>{step.label}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function ReviewSummary({ values, organizationName, onEdit }: {
  values: EventFormFields
  organizationName: string
  onEdit: (step: Exclude<WizardStep, 'review'>) => void
}) {
  const hasCapacity = Number.isInteger(values.capacity) && values.capacity >= 1
  const hasWindow = Number.isInteger(values.offer_window_minutes) && values.offer_window_minutes >= 1 && values.offer_window_minutes <= 1440
  return (
    <div className="ev-review-list">
      <div className="ev-review-row">
        <div className="ev-review-head">
          <strong>Basics</strong>
          <button type="button" className="ev-text-btn" onClick={() => onEdit('basics')}>Edit basics</button>
        </div>
        <p>{values.title.trim() || 'Untitled event'} · {categoryLabel(values.category)} · {organizationName || 'Organization'}</p>
        {values.description.trim() && <p style={{ marginTop: 4 }}>{values.description.trim()}</p>}
      </div>
      <div className="ev-review-row">
        <div className="ev-review-head">
          <strong>Date &amp; location</strong>
          <button type="button" className="ev-text-btn" onClick={() => onEdit('schedule')}>Edit schedule</button>
        </div>
        <p>
          Start: {values.starts_at ? values.starts_at.replace('T', ' ') : 'Pending'} ({values.timezone.trim() || 'Time zone pending'})
          {' · '}Closes: {values.registration_closes_at ? values.registration_closes_at.replace('T', ' ') : 'Pending'}
          {' · '}Confirm by: {values.confirmation_deadline ? values.confirmation_deadline.replace('T', ' ') : 'Pending'}
        </p>
        <p style={{ marginTop: 4 }}>
          Location: {[values.venue.trim(), values.city.trim()].filter(Boolean).join(', ') || 'Pending'}
        </p>
      </div>
      <div className="ev-review-row">
        <div className="ev-review-head">
          <strong>Registration</strong>
          <button type="button" className="ev-text-btn" onClick={() => onEdit('registration')}>Edit registration</button>
        </div>
        <p>
          {hasCapacity ? `${values.capacity.toLocaleString('en-IN')} seats` : 'Capacity pending'}
          {' · '}{hasWindow ? `${values.offer_window_minutes}-min offer window` : 'Offer window pending'}
          {' · '}Automatic FIFO waitlist &amp; QR check-in
        </p>
      </div>
    </div>
  )
}
