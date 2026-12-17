import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CalendarDays, MapPin, Search, UsersRound } from 'lucide-react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { backend } from '../../lib/amplify'
import { EventRegistration } from '../registrations/SeatPanel'
import { demoEvents } from '../workspaces/demo-data'
import { findPublicEvents, publicEventKeys, readPublishedEvent } from './event-data'
import {
  categoryLabel, eventCategories, eventDate, eventIdPattern, eventPhotoClass, eventStamp, isEventCategory,
} from './event-display'
import '@fontsource-variable/inter'
import '../workspaces/attendee.css'

function discoveryFilters(params: URLSearchParams) {
  const selectedCategory = params.get('category') ?? ''
  const page = Number(params.get('page'))
  return {
    title: (params.get('title') ?? '').trim().slice(0, 100),
    city: (params.get('city') ?? '').trim().slice(0, 100),
    category: isEventCategory(selectedCategory) ? selectedCategory : '',
    page: Number.isSafeInteger(page) && page > 0 && page <= 1000 ? page : 1,
  }
}

function isBengaluruCity(city: string) {
  const normalized = city.trim().toLowerCase()
  return !normalized || normalized.includes('bengaluru') || normalized.includes('bangalore')
}

export function PublicDiscovery() {
  const [params, setParams] = useSearchParams()
  const filters = discoveryFilters(params)
  const result = useQuery({
    queryKey: [...publicEventKeys, 'listing', filters],
    queryFn: () => findPublicEvents(filters),
    enabled: Boolean(backend),
  })
  const hasFilters = Boolean(filters.title || filters.city || filters.category)
  const showBengaluruArt = isBengaluruCity(filters.city)

  function pageLink(page: number) {
    const next = new URLSearchParams(params)
    if (page === 1) next.delete('page')
    else next.set('page', String(page))
    return { pathname: '/events', search: next.toString() }
  }

  function categoryLink(category: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (!category) next.delete('category')
    else next.set('category', category)
    return { pathname: '/events', search: next.toString() }
  }

  return (
    <section className="att-page">
      <div className="att-wrap">
        <div className="att-hero">
          {showBengaluruArt && (
            <img className="att-hero-art" src="/bengaluru.png" width={1120} height={448} alt="" decoding="async" />
          )}
          <div className="att-hero-content">
            <h1 className="page-title">Discover events</h1>
            <p className="att-hero-lead">
              {filters.city
                ? <>Find your next seat in <em>{filters.city}.</em></>
                : <>Find your next seat in <em>Bengaluru.</em></>}
            </p>
            <p className="att-hero-sub">Find upcoming meetups, hackathons, workshops and conferences.</p>
          </div>
        </div>

        <form
          key={[filters.title, filters.city, filters.category].join('|')}
          className="att-filter-panel"
          onSubmit={(event) => {
            event.preventDefault()
            const next = new URLSearchParams()
            for (const [key, value] of new FormData(event.currentTarget)) {
              if (typeof value === 'string' && value.trim()) next.set(key, value.trim())
            }
            setParams(next)
          }}
        >
          <div className="field">
            <label htmlFor="discovery-title">Event title</label>
            <input id="discovery-title" name="title" defaultValue={filters.title} maxLength={100} placeholder="Search by event name" />
          </div>
          <div className="field">
            <label htmlFor="discovery-city">City</label>
            <input id="discovery-city" name="city" defaultValue={filters.city} maxLength={100} placeholder="e.g. Bengaluru" />
          </div>
          <div className="field">
            <label htmlFor="discovery-category">Category</label>
            <select id="discovery-category" name="category" defaultValue={filters.category}>
              <option value="">All categories</option>
              {Object.entries(eventCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <button className="button button-primary" type="submit"><Search size={16} aria-hidden="true" /> Search events</button>
        </form>

        <div className="att-browse-meta">
          <div className="att-chips" role="navigation" aria-label="Filter by category">
            <Link className={`att-chip${!filters.category ? ' is-active' : ''}`} to={categoryLink('')}>All events</Link>
            {(['meetup', 'hackathon', 'workshop', 'conference'] as const).map((cat) => (
              <Link key={cat} className={`att-chip${filters.category === cat ? ' is-active' : ''}`} to={categoryLink(cat)}>
                {eventCategories[cat]}s
              </Link>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {hasFilters && <Link className="text-link" to="/events">Clear filters</Link>}
            {(!result.data || result.data.events.length > 0) && (
              <Link className="text-link" to="/demo/events">Browse sample events <ArrowRight size={15} aria-hidden="true" /></Link>
            )}
          </div>
        </div>

        <div className="att-headrow">
          <h2>Upcoming events</h2>
          {result.data && (
            <span className="att-tag is-gray">{result.data.events.length} {result.data.events.length === 1 ? 'event' : 'events'} on page {filters.page}</span>
          )}
        </div>

        {!backend ? (
          <PageState kind="error" title="Live events are unavailable">Start SeatRelay with the Amplify backend to browse published events.</PageState>
        ) : result.isPending ? (
          <PageState kind="loading" title="Loading events…" />
        ) : result.isError ? (
          <PageState
            kind="error"
            title="Couldn’t load events"
            action={<button type="button" className="button button-outline" onClick={() => void result.refetch()}>Try again</button>}
          />
        ) : result.data.events.length === 0 ? (
          <div className="att-empty">
            <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
            <h2>No upcoming events found</h2>
            <p>Try a different search or browse the sample events.</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
              {hasFilters && <Link className="button button-outline" to="/events">Clear filters</Link>}
              <Link className="button button-primary" to="/demo/events">Browse sample events</Link>
            </div>
          </div>
        ) : (
          <div className="att-cards">
            {result.data.events.map((event) => {
              const stamp = eventStamp(event.starts_at, event.timezone)
              return (
                <article className="att-card" key={event.id}>
                  <div style={event.cover_jpeg?{backgroundImage:`url(data:image/jpeg;base64,${event.cover_jpeg})`,backgroundSize:"cover"}:undefined} className={`att-photo ${eventPhotoClass(event.category)}`} aria-hidden="true" />
                  <div className="att-stamp" aria-hidden="true">
                    <strong>{stamp.day}</strong>
                    {stamp.month}
                  </div>
                  <div className="att-card-body">
                    <div className="att-card-top">
                      <span className="att-category">{categoryLabel(event.category)}</span>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {event.registration_paused && <span className="att-tag is-amber">Registration paused</span>}
                        <span className="att-tag is-gray">{event.capacity.toLocaleString('en-IN')} seats</span>
                      </div>
                    </div>
                    <h2>{event.title}</h2>
                    <p className="att-meta">
                      <CalendarDays size={16} aria-hidden="true" />
                      <time dateTime={event.starts_at}>{eventDate(event.starts_at, event.timezone)}</time>
                    </p>
                    <p className="att-meta">
                      <MapPin size={16} aria-hidden="true" />
                      <span>{event.venue} · {event.city}</span>
                    </p>
                    <div className="att-card-tail">
                      <span>{event.timezone}</span>
                      <Link to={`/events/${event.id}`}>Event details <ArrowRight size={15} aria-hidden="true" /></Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {(filters.page > 1 || result.data?.hasMore) && (
          <nav className="event-pager" aria-label="Event pages">
            {filters.page > 1 && <Link className="button button-outline" to={pageLink(filters.page - 1)}>Previous</Link>}
            <span>Page {filters.page}</span>
            {result.data?.hasMore && filters.page < 1000 && <Link className="button button-outline" to={pageLink(filters.page + 1)}>Next</Link>}
          </nav>
        )}
      </div>
    </section>
  )
}

export function PublicEventDetails() {
  const { id = '' } = useParams()
  const validId = eventIdPattern.test(id)
  const result = useQuery({
    queryKey: [...publicEventKeys, 'detail', id],
    queryFn: () => readPublishedEvent(id),
    enabled: Boolean(backend) && validId,
  })

  if (!validId && demoEvents.some(({ slug }) => slug === id)) return <Navigate replace to={`/demo/events/${id}`} />

  return (
    <section className="att-page">
      <div className="att-wrap">
        <Link className="att-back" to="/events"><ArrowLeft size={16} aria-hidden="true" /> Discover events</Link>
        {!validId ? <PageState kind="empty" title="Event unavailable">This event is not currently public.</PageState>
          : !backend ? <PageState kind="error" title="Live events are unavailable" />
          : result.isPending ? <PageState kind="loading" title="Loading event…" />
          : result.isError ? <PageState kind="error" title="Couldn’t load this event" action={<button type="button" className="button button-outline" onClick={() => void result.refetch()}>Try again</button>} />
          : !result.data ? <PageState kind="empty" title="Event unavailable">This event is not currently public.</PageState>
          : <PublishedEvent event={result.data} />}
      </div>
    </section>
  )
}

function PublishedEvent({ event }: { event: NonNullable<Awaited<ReturnType<typeof readPublishedEvent>>> }) {
  return (
    <div className="att-detail">
      <article className="att-detail-main">
        <div style={event.cover_jpeg?{backgroundImage:`url(data:image/jpeg;base64,${event.cover_jpeg})`,backgroundSize:"cover"}:undefined} className={`att-photo ${eventPhotoClass(event.category)}`} aria-hidden="true" />
        <span className="att-category">{categoryLabel(event.category)} · General admission</span>
        <h1>{event.title}</h1>
        <p className="att-detail-desc">{event.description}</p>
      </article>

      <aside className="att-booking" aria-label="Event information">
        <div className="att-booking-head">
          <h2>Event information</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {event.registration_paused && <span className="att-tag is-amber">Registration paused</span>}
            <span className="att-tag">{event.capacity.toLocaleString('en-IN')} seats</span>
          </div>
        </div>

        <div className="att-facts">
          <div className="att-fact">
            <span className="att-fact-icon" aria-hidden="true"><CalendarDays size={20} /></span>
            <div>
              <strong><time dateTime={event.starts_at}>{eventDate(event.starts_at, event.timezone)}</time></strong>
              <small>{event.timezone}</small>
            </div>
          </div>
          <div className="att-fact">
            <span className="att-fact-icon" aria-hidden="true"><MapPin size={20} /></span>
            <div>
              <strong>{event.venue}</strong>
              <small>{event.city}</small>
            </div>
          </div>
          <div className="att-fact">
            <span className="att-fact-icon" aria-hidden="true"><UsersRound size={20} /></span>
            <div>
              <strong>{event.capacity.toLocaleString('en-IN')} seats capacity</strong>
              <small>One registration per account</small>
            </div>
          </div>
        </div>

        <dl className="att-schedule-mini">
          <div><dt>Event time zone</dt><dd>{event.timezone}</dd></div>
          <div><dt>Registration deadline</dt><dd><time dateTime={event.registration_closes_at}>{eventDate(event.registration_closes_at, event.timezone)}</time></dd></div>
          <div><dt>Confirmation deadline</dt><dd><time dateTime={event.confirmation_deadline}>{eventDate(event.confirmation_deadline, event.timezone)}</time></dd></div>
        </dl>

        <EventRegistration eventId={event.id} registrationClosesAt={event.registration_closes_at} registrationPaused={event.registration_paused} />
      </aside>
    </div>
  )
}
