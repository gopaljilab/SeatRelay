import { ArrowLeft, ArrowRight, CalendarDays, MapPin, Search, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { eventPhotoClass } from '../features/events/event-display'
import { demoEvents } from '../features/workspaces/demo-data'
import '@fontsource-variable/inter'
import '../features/workspaces/attendee.css'

const sampleCategories = ['All events', 'Meetup', 'Hackathon', 'Workshop'] as const

function parseSampleStamp(dateText: string) {
  const match = dateText.match(/(\d{1,2})\s+([A-Za-z]{3})/)
  return match ? { day: match[1], month: match[2].toUpperCase() } : { day: '—', month: 'EV' }
}

export function SampleEventDiscovery() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('All events')

  const normalized = query.trim().toLowerCase()
  const filtered = demoEvents.filter((event) => {
    const matchesCat = category === 'All events' || event.type.toLowerCase() === category.toLowerCase()
    const haystack = `${event.title} ${event.venue} ${event.type} Bengaluru`.toLowerCase()
    return matchesCat && (!normalized || haystack.includes(normalized))
  })

  return (
    <section className="att-page">
      <div className="att-wrap">
        <div className="att-hero">
          <img className="att-hero-art" src="/bengaluru.png" width={1120} height={448} alt="" decoding="async" />
          <div className="att-hero-content">
            <span className="att-tag" style={{ marginBottom: 14 }}>Sample events · Illustrative data</span>
            <h1 className="page-title">Sample events</h1>
            <p className="att-hero-sub">Explore example meetups, hackathons and workshops.</p>
            <label className="att-search-bar">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search sample events"
                placeholder="Search by event or area"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
              />
              {query && (
                <button type="button" className="button button-outline button-small" onClick={() => setQuery('')}>Clear</button>
              )}
            </label>
          </div>
        </div>

        <div className="att-headrow">
          <h2>Upcoming sample events</h2>
          <div className="att-chips" role="group" aria-label="Filter sample events by type">
            {sampleCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`att-chip${category === cat ? ' is-active' : ''}`}
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
              >
                {cat === 'All events' ? cat : `${cat}s`}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="att-empty">
            <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
            <h2>No sample events found</h2>
            <p>Try another event name or clear your filters.</p>
            <button type="button" className="button button-outline" onClick={() => { setQuery(''); setCategory('All events') }}>Clear filters</button>
          </div>
        ) : (
          <div className="att-cards">
            {filtered.map((event, index) => {
              const stamp = parseSampleStamp(event.date)
              const seatsLeft = Math.max(0, event.capacity - event.registered)
              const photoFrame = index % 3 === 0 ? '' : index % 3 === 1 ? 'p1' : 'p2'
              return (
                <article className="att-card" key={event.slug}>
                  <div className={`att-photo ${photoFrame}`} aria-hidden="true" />
                  <div className="att-stamp" aria-hidden="true">
                    <strong>{stamp.day}</strong>
                    {stamp.month}
                  </div>
                  <div className="att-card-body">
                    <div className="att-card-top">
                      <span className="att-category">{event.type}</span>
                      <span className={`att-tag ${seatsLeft > 0 ? 'is-green' : 'is-amber'}`}>
                        {seatsLeft > 0 ? `${seatsLeft} sample seats left` : 'Waitlist example'}
                      </span>
                    </div>
                    <h2>{event.title}</h2>
                    <p className="att-meta"><CalendarDays size={16} aria-hidden="true" /> {event.date}</p>
                    <p className="att-meta"><MapPin size={16} aria-hidden="true" /> {event.venue}</p>
                    <div className="att-card-tail">
                      <span>Sample data</span>
                      <Link to={`/demo/events/${event.slug}`}>Event details <ArrowRight size={15} aria-hidden="true" /></Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

export function SampleEventDetails() {
  const { slug } = useParams()
  const event = demoEvents.find((item) => item.slug === slug)
  if (!event) return <NotFound />
  const seatsLeft = Math.max(0, event.capacity - event.registered)

  return (
    <section className="att-page">
      <div className="att-wrap">
        <Link className="att-back" to="/demo/events"><ArrowLeft size={16} aria-hidden="true" /> Sample events</Link>
        <div className="att-detail">
          <article className="att-detail-main">
            <div className={`att-photo ${eventPhotoClass(event.type.toLowerCase())}`} aria-hidden="true" />
            <span className="att-category">Sample event · {event.type}</span>
            <h1>{event.title}</h1>
            <p className="att-detail-desc">
              {event.registered} of {event.capacity} seats reserved in this example. This listing uses illustrative data to demonstrate SeatRelay discovery and event details.
            </p>
          </article>

          <aside className="att-booking" aria-label="Sample event details">
            <div className="att-booking-head">
              <h2>Sample preview</h2>
              <span className={`att-tag ${seatsLeft > 0 ? 'is-green' : 'is-amber'}`}>
                {seatsLeft > 0 ? `${seatsLeft} sample seats left` : 'Waitlist example'}
              </span>
            </div>
            <div className="att-facts">
              <div className="att-fact">
                <span className="att-fact-icon" aria-hidden="true"><CalendarDays size={20} /></span>
                <div><strong>{event.date}</strong><small>Illustrative schedule</small></div>
              </div>
              <div className="att-fact">
                <span className="att-fact-icon" aria-hidden="true"><MapPin size={20} /></span>
                <div><strong>{event.venue}</strong><small>Bengaluru</small></div>
              </div>
              <div className="att-fact">
                <span className="att-fact-icon" aria-hidden="true"><UsersRound size={20} /></span>
                <div><strong>{event.capacity} sample capacity</strong><small>{event.registered} reserved</small></div>
              </div>
            </div>
            <p className="att-offer-note" style={{ marginBottom: 18 }}>
              Bookings and live QR tickets are available only on published events with an active SeatRelay account.
            </p>
            <Link className="button button-primary" style={{ width: '100%', justifyContent: 'center' }} to="/attendee">
              Explore the attendee preview <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </div>
    </section>
  )
}

const informationalPages = {
  about: { title: 'About SeatRelay', text: 'SeatRelay helps event organizers turn empty seats into attendance through fair waiting lists, seat offers and visibility into check-ins.' },
  privacy: { title: 'Privacy', text: 'SeatRelay stores your account email, profile name, organization membership, event registrations, waitlist offers, ticket metadata and check-in records. Your theme preference is stored in your browser. Sample events and preview dashboards use illustrative data.' },
  terms: { title: 'Terms', text: 'SeatRelay provides event registration, FIFO waitlist offers and QR check-in features alongside illustrative sample previews. Registrations are limited to one per account per event and canceled seats cannot be re-claimed by the same account.' },
}

export function InfoPage({ page }: { page: keyof typeof informationalPages }) {
  const { title, text } = informationalPages[page]
  return <section className="container section-space content-page"><h1 className="page-title">{title}</h1><p className="section-copy">{text}</p></section>
}

export function NotFound() {
  return <section className="container section-space content-page"><h1 className="page-title">Page not found</h1><p className="section-copy">Check the address or return to SeatRelay.</p><Link className="button button-primary" to="/">Go to SeatRelay</Link></section>
}
