import { ArrowUpRight, BarChart3, Check, Clock3, X } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router'

const OrganizerAreaChart = lazy(() => import('./OrganizerAreaChart'))

const capacity = 32
const confirmed = 30
const checkedIn = 27
const metrics = [
  ['Venue capacity', capacity],
  ['Confirmed', confirmed],
  ['Waiting', 8],
  ['Active offers', 2],
  ['Recovered', 4],
  ['Check-in rate', `${Math.round(checkedIn / confirmed * 100)}%`],
] as const

const arrivals = [
  { at: '6:00', count: 4 },
  { at: '6:05', count: 8 },
  { at: '6:10', count: 12 },
  { at: '6:15', count: 16 },
  { at: '6:20', count: 21 },
  { at: '6:25', count: 24 },
  { at: '6:30', count: checkedIn },
] as const

const activity = [
  { title: 'Waitlist offer accepted', detail: 'Seat D6 confirmed', time: '6:28 pm', tone: 'green', icon: Check },
  { title: 'Timed offer sent', detail: 'Seat D6 on hold', time: '6:26 pm', tone: 'brand', icon: Clock3 },
  { title: 'Registration cancelled', detail: 'Seat D6 released', time: '6:25 pm', tone: 'muted', icon: X },
] as const

export function OrganizerPreview() {
  return (
    <section className="organizer-preview-section section-space" id="organizers" tabIndex={-1} aria-labelledby="organizer-title" data-scroll-section>
      <div className="container">
        <div className="landing-heading-row" data-scroll-reveal>
          <div>
            <p className="eyebrow dash-eyebrow">For organizers</p>
            <h2 id="organizer-title" className="section-title">See the room as it fills.</h2>
            <p className="section-copy">Track registrations, offers and arrivals in one workspace.</p>
          </div>
          <Link className="button button-outline" to="/organizer/preview">
            Explore sample dashboard <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className="panel dashboard-preview">
          <header className="preview-top">
            <span className="feature-icon preview-brand-icon"><BarChart3 size={18} aria-hidden="true" /></span>
            <h3>Bengaluru Developer Meetup</h3>
            <span className="demo-label">Sample data</span>
          </header>

          <dl className="preview-stat-grid" aria-label="Sample event metrics">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <div className="preview-content">
            <section className="preview-trend" aria-labelledby="preview-trend-title">
              <h4 id="preview-trend-title">Arrivals over time</h4>
              <p className="preview-total">{checkedIn} of {capacity} seats occupied by 6:30 pm</p>
              <Suspense fallback={<div className="preview-area-fallback" aria-hidden="true" />}>
                <OrganizerAreaChart data={arrivals} capacity={capacity} />
              </Suspense>
              <div
                className="preview-check-ins preview-meter"
                role="progressbar"
                aria-label="Checked in"
                aria-valuenow={checkedIn}
                aria-valuemax={capacity}
                aria-valuetext={`${checkedIn} of ${capacity} seats`}
              >
                <span aria-hidden="true" data-scroll-fill style={{ width: `${checkedIn / capacity * 100}%` }} />
              </div>
            </section>

            <section className="preview-activity" aria-labelledby="preview-activity-title">
              <h4 id="preview-activity-title">Recent activity</h4>
              <ul role="list">
                {activity.map(({ title, detail, time, tone, icon: Icon }) => (
                  <li key={title}>
                    <span className={`preview-activity-icon is-${tone}`}>
                      <Icon size={15} strokeWidth={2.2} aria-hidden="true" />
                    </span>
                    <div className="preview-activity-copy">
                      <strong>{title}</strong>
                      <p>{detail}</p>
                    </div>
                    <time>{time}</time>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </section>
  )
}
