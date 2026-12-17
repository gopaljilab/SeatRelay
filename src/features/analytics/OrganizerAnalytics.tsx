import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock3, Download, RefreshCw, RotateCcw, Ticket } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { AccountGate } from '../auth/AccountGate'
import { eventDate } from '../events/event-display'
import { listOrganizations, organizationKey } from '../organizations/organization-data'
import { analyticsCsvFilename, buildAnalyticsCsv } from './analytics-csv'
import { readOrganizerAnalytics, type AnalyticsReport } from './analytics-data'
import {
  attendanceRate, defaultAttendancePercent, forecastAttendance, minimumHistoryConfirmations, minimumHistoryEvents, ratio,
} from './attendance-model'

const integer = new Intl.NumberFormat('en-IN')
const percentage = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 })
const percent = (value: number | null) => value === null ? '—' : percentage.format(value)
const counted = (value: number, singular: string) => `${integer.format(value)} ${singular}${value === 1 ? '' : 's'}`
const refreshInterval = 15_000

export function OrganizerAnalytics() {
  return (
    <>
      <div className="workspace-title">
        <div><h1>Event analytics</h1><p>Track check-ins, recovered seats and expected attendance.</p></div>
      </div>
      <AccountGate>{(user) => <OrganizationAnalytics key={user.id} userId={user.id} />}</AccountGate>
    </>
  )
}

function OrganizationAnalytics({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams()
  const organizations = useQuery({
    queryKey: organizationKey(userId), queryFn: () => listOrganizations(userId), refetchInterval: refreshInterval,
  })
  if (organizations.isPending) return <PageState kind="loading" title="Loading organizations…" />
  if (organizations.isError) return <PageState kind="error" title="Couldn’t load your organizations"
    action={<button className="button button-outline" type="button" onClick={() => void organizations.refetch()}>Try again</button>} />

  const managed = organizations.data.filter(({ access }) => access === 'owner' || access === 'organizer')
  const requested = params.get('organization')
  const selected = requested ? managed.find(({ id }) => id === requested) : managed[0]
  if (managed.length === 0) return <PageState kind="empty" title="Organizer access required"
    action={<Link className="button button-outline" to="/organizer/settings">Organization settings</Link>}>
    Organization owners and delegated organizers can view event analytics.
  </PageState>

  return (
    <>
      <div className="panel dashboard-panel analytics-filter">
        <div className="field">
          <label htmlFor="analytics-organization">Organization</label>
          <select id="analytics-organization" value={selected?.id ?? ''}
            onChange={(event) => setParams({ organization: event.target.value })}>
            {!selected && <option value="" disabled>Choose an organization</option>}
            {managed.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <p className="dashboard-note">Published events starting in the past 90 days or next 90 days.</p>
        {selected && <Link className="button button-outline" to={`/organizer/events?organization=${selected.id}`}>Organization events</Link>}
      </div>
      {selected ? <AnalyticsReportPanel key={selected.id} organizationId={selected.id} organizationName={selected.name} userId={userId} />
        : <PageState kind="empty" title="Organization unavailable" />}
    </>
  )
}

function AnalyticsReportPanel({ organizationId, organizationName, userId }: {
  organizationId: string
  organizationName: string
  userId: string
}) {
  const report = useQuery({
    queryKey: ['private', userId, 'organizer-analytics', organizationId],
    queryFn: () => readOrganizerAnalytics(organizationId), refetchInterval: refreshInterval,
  })

  if (report.isPending) return <PageState kind="loading" title="Loading event analytics…" />
  if (report.isError) return isForbidden(report.error)
    ? <PageState kind="empty" title="Organizer access required">Your current organization role can’t read this report.</PageState>
    : <PageState kind="error" title="Couldn’t load event analytics"
      action={<button className="button button-outline" type="button" onClick={() => void report.refetch()}>Try again</button>} />
  if (report.data.totals.events === 0) return (
    <section className="panel org-empty-panel">
      <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
      <h2>No published events in this period</h2>
      <p>Publish an event in this date range to see its analytics here.</p>
      <Link className="button button-primary" to={`/organizer/events/new?organization=${organizationId}`}>Create an event</Link>
    </section>
  )

  const { as_of, totals, recent, upcoming } = report.data
  const occupancy = ratio(totals.settled_check_ins, totals.settled_capacity)
  const conversion = ratio(totals.recovered, totals.joined)
  const secondaryMetrics = [
    ['Published events', integer.format(totals.events)],
    ['Registrations', integer.format(totals.registrations)],
    ['Available seats', integer.format(totals.available)],
    ['Active offers', integer.format(totals.active_offers)],
    ['Recorded occupancy', percent(occupancy)],
    ['Waitlist conversion', percent(conversion)],
  ]

  return (
    <>
      <div className="analytics-refresh">
        <p className="dashboard-note">Updated <time dateTime={as_of}>{new Date(as_of).toLocaleTimeString('en-IN')}</time></p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            className="button button-outline"
            type="button"
            onClick={() => {
              const csv = buildAnalyticsCsv(organizationName, report.data)
              const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
              const link = document.createElement('a')
              link.href = url
              link.download = analyticsCsvFilename(organizationName, as_of)
              link.click()
              window.setTimeout(() => URL.revokeObjectURL(url), 1000)
            }}
          >
            <Download size={16} aria-hidden="true" /> Export CSV
          </button>
          <button className="button button-outline" type="button" disabled={report.isFetching} onClick={() => void report.refetch()}>
            <RefreshCw size={16} aria-hidden="true" /> {report.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>
      <dl className="org-stats" aria-label="Organization metrics">
        <div className="org-stat is-hero">
          <dt><Ticket size={17} aria-hidden="true" /> Confirmed attendees</dt>
          <dd>
            <div className="org-stat-value">{integer.format(totals.confirmed)}</div>
            <span className="org-stat-hint">{integer.format(totals.active_offers)} active offers held</span>
            <img className="org-stat-chair" src="/seat-ticket.png" width={768} height={768} alt="" decoding="async" />
          </dd>
        </div>
        <div className="org-stat">
          <dt><CheckCircle2 size={17} aria-hidden="true" /> Recorded check-ins</dt>
          <dd>
            <div className="org-stat-value">{integer.format(totals.checked_in)}</div>
            <span className="org-stat-hint">{percent(occupancy)} recorded occupancy</span>
          </dd>
        </div>
        <div className="org-stat is-amber">
          <dt><Clock3 size={17} aria-hidden="true" /> Currently waitlisted</dt>
          <dd>
            <div className="org-stat-value">{integer.format(totals.waiting)}</div>
            <span className="org-stat-hint">{integer.format(totals.active_offers)} active offers</span>
          </dd>
        </div>
        <div className="org-stat is-green">
          <dt><RotateCcw size={17} aria-hidden="true" /> Recovered seats</dt>
          <dd>
            <div className="org-stat-value">{integer.format(totals.recovered)}</div>
            <span className="org-stat-hint">{percent(conversion)} waitlist conversion</span>
          </dd>
        </div>
      </dl>
      <dl className="org-submetrics" aria-label="Additional organization metrics">
        {secondaryMetrics.map(([label, value]) => <div className="org-submetric" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="dashboard-grid">
        <section className="panel dashboard-panel" aria-labelledby="recorded-occupancy-title">
          <h2 id="recorded-occupancy-title">Recorded occupancy</h2>
          <p className="analytics-value">{percent(occupancy)}</p>
          {totals.settled_capacity > 0 && (
            <progress className="analytics-meter" value={totals.settled_check_ins} max={totals.settled_capacity} aria-label="Overall recorded occupancy" />
          )}
          <p className="dashboard-note">{totals.settled_events === 0 ? 'Occupancy appears 24 hours after an event starts.'
            : `${counted(totals.settled_check_ins, 'check-in')} across ${counted(totals.settled_capacity, 'seat')} at events that started at least 24 hours ago.`}</p>
          {recent.length > 0 && <>
            <h3 className="funnel-title">Recent events</h3>
            <ul className="analytics-event-list">
              {recent.map((event) => <li key={event.id}>
                <div><Link className="text-link" to={`/organizer/events/${event.id}/edit`}>{event.title}</Link>
                  <small>{eventDate(event.starts_at, event.timezone)}</small></div>
                <div><strong>{event.checked_in} / {event.capacity}</strong>
                  <progress value={event.checked_in} max={event.capacity} aria-label={`${event.title} recorded check-ins`} /></div>
              </li>)}
            </ul>
          </>}
        </section>
        <section className="panel dashboard-panel" aria-labelledby="waitlist-conversion-title">
          <h2 id="waitlist-conversion-title">Waitlist conversion</h2>
          <p className="analytics-value">{percent(conversion)}</p>
          <p className="dashboard-note">{totals.joined === 0 ? 'No waitlist entries in this period.' : 'Accepted offers divided by waitlist joins. Each registration counts once per event.'}</p>
          <ul className="funnel-list funnel-bars">
            {([
              ['Joined waitlist', totals.joined],
              ['Received an offer', totals.offered],
              ['Accepted an offer (recovered)', totals.recovered],
              ['Checked in from the waitlist', totals.recovered_check_ins],
            ] as const).map(([label, value]) => (
              <li key={label}>
                <div className="funnel-bar-row"><span>{label}</span><strong>{integer.format(value)}</strong></div>
                {totals.joined > 0 && <div className="funnel-bar-track" aria-hidden="true"><span style={{ width: `${Math.min(100, value / totals.joined * 100)}%` }} /></div>}
              </li>
            ))}
          </ul>
        </section>
        <ForecastSection totals={totals} upcoming={upcoming} />
      </div>
    </>
  )
}

function ForecastSection({ totals, upcoming }: {
  totals: AnalyticsReport['totals']
  upcoming: AnalyticsReport['upcoming']
}) {
  const [assumption, setAssumption] = useState(defaultAttendancePercent)
  const history = { events: totals.history_events, confirmed: totals.history_confirmed, checkedIn: totals.history_check_ins }
  const model = attendanceRate(history, assumption)
  const estimate = forecastAttendance({
    capacity: totals.upcoming_capacity, confirmed: totals.upcoming_confirmed, checkedIn: totals.upcoming_check_ins,
  }, model.rate)
  return (
    <section className="panel dashboard-panel analytics-forecast" aria-labelledby="forecast-title">
      <h2 id="forecast-title">Attendance forecast</h2>
      {totals.upcoming_events === 0 ? <p className="dashboard-note">No upcoming published events in this period.</p> : (
        <>
          <div className="analytics-forecast-summary">
            <div>
              <p className="analytics-value">{integer.format(estimate)} <span>{estimate === 1 ? 'estimated check-in' : 'estimated check-ins'}</span></p>
              <p className="dashboard-note">Across {counted(totals.upcoming_events, 'upcoming event')} with {counted(totals.upcoming_confirmed, 'confirmed attendee')}.</p>
              <p className="dashboard-note">{model.source === 'history'
                ? `${percent(model.rate)} historical attendance rate from ${history.checkedIn} check-ins and ${history.confirmed} confirmations across ${history.events} events.`
                : `Assumption-based estimate. SeatRelay uses history after ${minimumHistoryEvents} eligible events and ${minimumHistoryConfirmations} confirmations.`}</p>
            </div>
            {model.source === 'assumption' && <div className="field analytics-assumption">
              <label htmlFor="attendance-assumption">Assumed attendance rate <output htmlFor="attendance-assumption">{assumption}%</output></label>
              <input id="attendance-assumption" type="range" min={0} max={100} step={1} value={assumption}
                onChange={(event) => setAssumption(event.currentTarget.valueAsNumber)} />
            </div>}
          </div>
          <details className="analytics-method">
            <summary>How the forecast is calculated</summary>
            <p>Recorded check-ins plus the remaining confirmed attendees multiplied by the attendance rate. Estimates are rounded and capped at confirmed seats and event capacity.</p>
            <p>History uses events that started at least 24 hours ago and have a recorded check-in. The rate divides total check-ins by total confirmations in that cohort. Excluding events without check-in records can raise the rate.</p>
          </details>
          <h3 className="funnel-title">{upcoming.length < totals.upcoming_events ? 'Next 12 upcoming events' : 'Upcoming events'}</h3>
          <ul className="analytics-event-list">
            {upcoming.map((event) => <li key={event.id}>
              <div><Link className="text-link" to={`/organizer/events/${event.id}/edit`}>{event.title}</Link>
                <small>{eventDate(event.starts_at, event.timezone)}</small></div>
              <div><strong>{forecastAttendance({ capacity: event.capacity, confirmed: event.confirmed, checkedIn: event.checked_in }, model.rate)} estimated</strong>
                <small>{event.confirmed} confirmed · {event.capacity} seats</small></div>
            </li>)}
          </ul>
        </>
      )}
    </section>
  )
}

function isForbidden(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '42501'
}
