import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, CheckCircle2, Clock3, Plus, RotateCcw, Ticket } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PageState } from '../../components/ui'
import { demoActivity, demoEvents, demoOccupancy, demoRollup, demoTrend } from './demo-data'
import type { Role } from './workspace-pages'

const secondaryMetrics = [
  ['Total events', demoEvents.length],
  ['Total registrations', demoRollup.registrations],
  ['Available seats', demoRollup.capacity - demoRollup.confirmed - demoRollup.activeOffers],
  ['Actual occupancy', `${Math.round(demoRollup.checkedIn / demoRollup.pastEventCapacity * 100)}%`],
  ['Forecast check-ins', `≈${Math.round(demoRollup.upcomingConfirmed * demoRollup.forecastRate)}`],
  ['Active offers', demoRollup.activeOffers],
] as const

function dashboardSnapshot(state: string | null) {
  return new Promise<typeof demoEvents>((resolve, reject) => {
    window.setTimeout(() => {
      if (state === 'error') return reject(new Error('Demo request failed'))
      resolve(state === 'empty' ? [] : demoEvents)
    }, 250)
  })
}

export function Dashboard({ role }: { role: Role }) {
  const [params, setParams] = useSearchParams()
  const state = params.get('state')
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['demo-dashboard', state],
    queryFn: () => dashboardSnapshot(state),
    staleTime: Infinity,
    retry: false,
  })
  const organizer = role === 'organizer'

  return (
    <>
      <div className="workspace-title">
        <div>
          <p className="eyebrow">Sample workspace</p>
          <h1>{organizer ? 'Organizer overview' : 'Attendee overview'}</h1>
          <p>{organizer ? 'See how registrations turn into occupied seats.' : 'Keep track of your registrations and seat offers.'}</p>
        </div>
        <Link className="button button-primary" to={organizer ? '/organizer/events/new' : '/events'}>
          {organizer ? <><Plus size={17} aria-hidden="true" /> Create an event</> : <>Discover events <ArrowUpRight size={16} aria-hidden="true" /></>}
        </Link>
      </div>
      <div className="demo-toolbar">
        <div className="demo-toolbar-meta">
          <p>Illustrative data</p>
          {organizer && <Link className="text-link" to="/organizer/analytics">Open live analytics <ArrowUpRight size={15} aria-hidden="true" /></Link>}
        </div>
        <label>Preview data <select value={state === 'empty' || state === 'error' ? state : 'populated'} onChange={(event) => {
          const next = new URLSearchParams(params)
          if (event.target.value === 'populated') next.delete('state')
          else next.set('state', event.target.value)
          setParams(next)
        }}><option value="populated">Populated</option><option value="empty">Empty</option><option value="error">Error</option></select></label>
      </div>
      {isPending || (isFetching && !data) ? <PageState kind="loading" title="Loading workspace…" />
        : isError ? <PageState kind="error" title="Couldn’t load this workspace" action={<button className="button button-outline" type="button" onClick={() => void refetch()}>Try again</button>}>This preview shows how a request failure would appear.</PageState>
        : data.length === 0 ? (
          organizer ? (
            <section className="panel org-empty-panel">
              <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
              <h2>No events yet</h2>
              <p>Open Events to manage your organization’s listings.</p>
              <Link className="button button-outline" to="/organizer/events">Manage events</Link>
            </section>
          ) : (
            <PageState kind="empty" title="No registrations yet" action={<Link className="button button-outline" to="/events">Discover events</Link>}>Your registrations will appear when booking is available.</PageState>
          )
        )
        : organizer ? <OrganizerOverview /> : <AttendeeOverview />}
    </>
  )
}

function OrganizerOverview() {
  return (
    <>
      <dl className="org-stats" aria-label="Key sample metrics">
        <div className="org-stat is-hero">
          <dt><Ticket size={17} aria-hidden="true" /> Confirmed attendees</dt>
          <dd>
            <div className="org-stat-value">{demoRollup.confirmed}<small> / {demoRollup.capacity}</small></div>
            <span className="org-stat-hint">{demoRollup.activeOffers} seats on hold</span>
            <img className="org-stat-chair" src="/seat-ticket.png" width={768} height={768} alt="" decoding="async" />
          </dd>
        </div>
        <div className="org-stat">
          <dt><CheckCircle2 size={17} aria-hidden="true" /> Checked-in attendees</dt>
          <dd>
            <div className="org-stat-value">{demoRollup.checkedIn}<small> / {demoRollup.pastEventCapacity}</small></div>
            <span className="org-stat-hint">{Math.round(demoRollup.checkedIn / demoRollup.pastEventCapacity * 100)}% past-event occupancy</span>
          </dd>
        </div>
        <div className="org-stat is-amber">
          <dt><Clock3 size={17} aria-hidden="true" /> Waitlisted attendees</dt>
          <dd>
            <div className="org-stat-value">{demoRollup.waitlisted}</div>
            <span className="org-stat-hint">{demoRollup.activeOffers} active offers</span>
          </dd>
        </div>
        <div className="org-stat is-green">
          <dt><RotateCcw size={17} aria-hidden="true" /> Recovered seats</dt>
          <dd>
            <div className="org-stat-value">{demoRollup.recovered}</div>
            <span className="org-stat-hint">Seats filled again</span>
          </dd>
        </div>
      </dl>

      <dl className="org-submetrics" aria-label="Additional sample metrics">
        {secondaryMetrics.map(([label, value]) => (
          <div className="org-submetric" key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>

      <div className="dashboard-grid">
        <section className="panel dashboard-panel" aria-labelledby="trend-title">
          <h2 id="trend-title">Registration and reservation trend</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={demoTrend} margin={{ left: -10, top: 10, right: 24, bottom: 2 }}>
                <CartesianGrid vertical={false} stroke="var(--od-line)" strokeDasharray="3 3" />
                <XAxis dataKey="day" stroke="var(--od-muted)" tickLine={false} dy={6} padding={{ left: 10, right: 10 }} />
                <YAxis stroke="var(--od-muted)" tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--od-surface)', borderColor: 'var(--od-line)', borderRadius: 10 }} />
                <Legend />
                <Line dataKey="registrations" name="Registrations" stroke="var(--od-accent)" strokeWidth={2.5} isAnimationActive={false} />
                <Line dataKey="reserved" name="Reserved seats" stroke="var(--od-green)" strokeWidth={2.5} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="dashboard-note">Sample week. Friday ended with {demoTrend[demoTrend.length - 1].registrations} registrations and {demoTrend[demoTrend.length - 1].reserved} reserved seats.</p>
        </section>
        <section className="panel dashboard-panel" aria-labelledby="occupancy-title">
          <h2 id="occupancy-title">Actual occupancy over time</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={demoOccupancy} margin={{ left: 0, top: 10, right: 24, bottom: 2 }}>
                <defs>
                  <linearGradient id="orgOccFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--od-accent)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--od-accent)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--od-line)" strokeDasharray="3 3" />
                <XAxis dataKey="time" stroke="var(--od-muted)" tickLine={false} dy={6} padding={{ left: 12, right: 10 }} />
                <YAxis domain={[0, 100]} unit="%" stroke="var(--od-muted)" tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--od-surface)', borderColor: 'var(--od-line)', borderRadius: 10 }} />
                <Area type="monotone" dataKey="occupancy" name="Occupancy (%)" stroke="var(--od-accent)" strokeWidth={2.5} fill="url(#orgOccFill)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="dashboard-note">Sample check-in window. {demoRollup.checkedIn} of {demoRollup.pastEventCapacity} people checked in by 09:30.</p>
        </section>
      </div>
      <div className="dashboard-bottom-grid">
        <section className="panel dashboard-panel">
          <h2>Capacity breakdown</h2>
          <div className="preview-bars">
            <div><span>Confirmed</span><strong>{demoRollup.confirmed} / {demoRollup.capacity}</strong><progress value={demoRollup.confirmed} max={demoRollup.capacity} aria-label={`${demoRollup.confirmed} of ${demoRollup.capacity} seats confirmed`} /></div>
            <div><span>Reserved by an active offer</span><strong>{demoRollup.activeOffers} / {demoRollup.capacity}</strong><progress value={demoRollup.activeOffers} max={demoRollup.capacity} aria-label={`${demoRollup.activeOffers} of ${demoRollup.capacity} seats held for an active offer`} /></div>
          </div>
          <h2 className="funnel-title">Waitlist conversion</h2>
          <ul className="funnel-list">
            <li><span>Waitlisted</span><strong>{demoRollup.waitlisted}</strong></li>
            <li><span>Offers sent</span><strong>{demoRollup.offersSent}</strong></li>
            <li><span>Seats recovered</span><strong>{demoRollup.recovered}</strong></li>
          </ul>
        </section>
        <section className="panel dashboard-panel">
          <h2>Upcoming events</h2>
          <ul className="activity-list">
            {demoEvents.slice(1).map((event) => <li key={event.slug}><div><Link to={`/demo/events/${event.slug}`}>{event.title}</Link><small>{event.date} · {event.venue}</small></div><span>{event.registered}/{event.capacity}</span></li>)}
          </ul>
        </section>
        <section className="panel dashboard-panel">
          <h2>Recent seat activity</h2>
          <ul className="org-activity-list">
            {demoActivity.map((item) => {
              const Icon = item.action.includes('accepted') ? CheckCircle2 : item.action.includes('offer') ? Clock3 : Ticket
              const tone = item.action.includes('accepted') ? 'is-green' : item.action.includes('offer') ? 'is-amber' : ''
              return (
                <li key={item.action}>
                  <span className={`org-activity-icon ${tone}`} aria-hidden="true"><Icon size={16} /></span>
                  <div><strong>{item.action}</strong><small>{item.detail}</small></div>
                  <span>{item.time}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </>
  )
}

function AttendeeOverview() {
  return (
    <div className="att-overview-grid">
      <section className="att-overview-card">
        <h2>Upcoming registrations</h2>
        <div className="att-listrow is-simple" style={{ padding: 16, boxShadow: 'none' }}>
          <div className="att-listrow-body" style={{ gap: 4 }}>
            <Link className="text-link" to="/demo/events/campus-build-day">Campus Build Day</Link>
            <small>Sun, 24 Jan 2027 · Koramangala, Bengaluru</small>
          </div>
          <span className="att-tag is-green">Confirmed</span>
        </div>
        <Link className="text-link" to="/attendee/events">Go to my events <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </section>
      <div className="att-empty" style={{ padding: '28px 20px' }}>
        <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" style={{ width: 120 }} />
        <h2>No active seat offers</h2>
        <p>A time-limited offer will appear here when a seat becomes available.</p>
        <Link className="button button-outline" to="/attendee/offers">View seat offers</Link>
      </div>
    </div>
  )
}
