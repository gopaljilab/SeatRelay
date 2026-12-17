import { useQuery } from '@tanstack/react-query'
import { Armchair, CheckCircle2, Clock3, RotateCcw, Ticket, X } from 'lucide-react'
import { eventDate } from '../events/event-display'
import { readAllocation } from './seat-data'

const activityLabels: Record<string, string> = {
  registration_confirmed: 'Registration confirmed',
  registration_waitlisted: 'Attendee joined the waitlist',
  registration_canceled: 'Registration canceled',
  registration_expired: 'Registration expired',
  offer_created: 'Seat offered to the next attendee',
  offer_accepted: 'Seat offer accepted',
  offer_declined: 'Seat offer declined',
  offer_expired: 'Seat offer expired',
  offer_revoked: 'Seat offer withdrawn',
}

function activityIcon(action: string) {
  if (action === 'offer_accepted' || action === 'registration_confirmed') return { icon: CheckCircle2, tone: 'is-green' }
  if (action === 'offer_created' || action === 'registration_waitlisted') return { icon: Clock3, tone: 'is-amber' }
  if (action.includes('canceled') || action.includes('declined') || action.includes('expired') || action.includes('revoked')) {
    return { icon: X, tone: 'is-gray' }
  }
  return { icon: Ticket, tone: '' }
}

export function AllocationSummary({ userId, eventId, timezone }: { userId: string; eventId: string; timezone: string }) {
  const result = useQuery({
    queryKey: ['private', userId, 'seat-allocation', eventId],
    queryFn: () => readAllocation(eventId),
    refetchInterval: 5_000,
  })

  if (result.isPending) {
    return (
      <section className="panel account-panel seat-summary" aria-labelledby="allocation-title">
        <h2 id="allocation-title">Seat allocation</h2>
        <p role="status">Loading seat activity…</p>
      </section>
    )
  }

  if (result.isError) {
    return (
      <section className="panel account-panel seat-summary" aria-labelledby="allocation-title">
        <h2 id="allocation-title">Seat allocation</h2>
        <div role="alert">
          <p>Couldn’t load seat activity.</p>
          <button className="button button-outline" type="button" onClick={() => void result.refetch()}>Try again</button>
        </div>
      </section>
    )
  }

  const { capacity, confirmed, waiting, offers, unreserved, recovered, checkedIn, activity } = result.data
  const regularConfirmed = Math.max(0, confirmed - recovered)
  const checkInRate = confirmed > 0 ? Math.round((checkedIn / confirmed) * 100) : 0
  const showSeatTiles = capacity <= 64
  const slots = showSeatTiles ? [
    ...Array.from({ length: regularConfirmed }, (_, i) => ({ key: `c-${i}`, state: 'confirmed', label: 'Confirmed' })),
    ...Array.from({ length: recovered }, (_, i) => ({ key: `r-${i}`, state: 'recovered', label: 'Recovered' })),
    ...Array.from({ length: offers }, (_, i) => ({ key: `o-${i}`, state: 'offered', label: 'On hold' })),
    ...Array.from({ length: unreserved }, (_, i) => ({ key: `u-${i}`, state: 'open', label: 'Open' })),
  ].slice(0, capacity) : []

  return (
    <div style={{ marginTop: 24 }}>
      <dl className="org-stats" aria-label="Seat counts">
        <div className="org-stat is-hero">
          <dt><Ticket size={17} aria-hidden="true" /> Confirmed</dt>
          <dd>
            <div className="org-stat-value">{confirmed}<small> / {capacity}</small></div>
            <span className="org-stat-hint">{offers} held · {unreserved} unreserved</span>
            <img className="org-stat-chair" src="/seat-ticket.png" width={768} height={768} alt="" decoding="async" />
          </dd>
        </div>
        <div className="org-stat">
          <dt><CheckCircle2 size={17} aria-hidden="true" /> Recorded check-ins</dt>
          <dd>
            <div className="org-stat-value">{checkedIn}<small> / {confirmed}</small></div>
            <span className="org-stat-hint">{confirmed > 0 ? `${checkInRate}% of confirmed` : 'No confirmed attendees yet'}</span>
          </dd>
        </div>
        <div className="org-stat is-amber">
          <dt><Clock3 size={17} aria-hidden="true" /> Waiting</dt>
          <dd>
            <div className="org-stat-value">{waiting}</div>
            <span className="org-stat-hint">{offers} active offers</span>
          </dd>
        </div>
        <div className="org-stat is-green">
          <dt><RotateCcw size={17} aria-hidden="true" /> Recovered seats</dt>
          <dd>
            <div className="org-stat-value">{recovered}</div>
            <span className="org-stat-hint">Counted among confirmed</span>
          </dd>
        </div>
      </dl>

      <div className="org-capacity-split">
        <section className="panel dashboard-panel" aria-labelledby="allocation-title">
          <div className="org-panel-head">
            <h2 id="allocation-title">Seat allocation</h2>
            <span className="org-badge is-gray">General admission · {capacity}</span>
          </div>
          {showSeatTiles ? (
            <>
              <div className="org-seat-stage" aria-hidden="true">Capacity overview</div>
              <div className="org-seat-grid" role="img" aria-label={`${regularConfirmed} standard confirmed, ${recovered} recovered, ${offers} held for offers, and ${unreserved} open out of ${capacity} capacity`}>
                {slots.map((slot) => (
                  <span key={slot.key} className={`org-seat-slot is-${slot.state}`} title={slot.label}>
                    <Armchair size={24} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="org-seg-bar" role="img" aria-label={`${regularConfirmed} standard confirmed, ${recovered} recovered, ${offers} held for offers, and ${unreserved} open out of ${capacity} capacity`}>
              {regularConfirmed > 0 && <span className="is-confirmed" style={{ width: `${(regularConfirmed / capacity) * 100}%` }} />}
              {recovered > 0 && <span className="is-recovered" style={{ width: `${(recovered / capacity) * 100}%` }} />}
              {offers > 0 && <span className="is-offered" style={{ width: `${(offers / capacity) * 100}%` }} />}
            </div>
          )}
          <ul className="org-seat-legend" aria-label="Capacity status legend">
            <li><i className="is-confirmed" aria-hidden="true" /> Confirmed ({regularConfirmed})</li>
            <li><i className="is-recovered" aria-hidden="true" /> Recovered ({recovered})</li>
            <li><i className="is-offered" aria-hidden="true" /> On hold ({offers})</li>
            <li><i className="is-open" aria-hidden="true" /> Open ({unreserved})</li>
          </ul>
          <div className="allocation-meter" style={{ marginTop: 18 }}>
            <p>{checkedIn} of {capacity} seats checked in</p>
            <progress aria-label="Check-ins against venue capacity" value={checkedIn} max={capacity} />
          </div>
          <p className="org-panel-note">
            This event uses general-admission capacity counts. Assigned seat numbers, attendee rosters, and individual waitlist/offer countdowns are not exposed by the current backend API.
          </p>
        </section>

        <section className="panel dashboard-panel" aria-labelledby="allocation-activity-title">
          <div className="org-panel-head">
            <h2 id="allocation-activity-title">Recent activity</h2>
            <span className="org-badge is-gray">{timezone}</span>
          </div>
          {activity.length ? (
            <ul className="org-activity-list" aria-label="Recent allocation activity">
              {activity.map((entry) => {
                const { icon: Icon, tone } = activityIcon(entry.action)
                return (
                  <li key={entry.id}>
                    <span className={`org-activity-icon ${tone}`} aria-hidden="true"><Icon size={16} /></span>
                    <span>{activityLabels[entry.action] ?? entry.action}</span>
                    <time dateTime={entry.created_at}>{eventDate(entry.created_at, timezone)}</time>
                  </li>
                )
              })}
            </ul>
          ) : <p className="org-panel-note">Activity appears here when someone registers.</p>}
        </section>
      </div>
    </div>
  )
}
