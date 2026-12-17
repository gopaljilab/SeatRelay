import { requireBackend } from '../../lib/amplify'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, Bell, CalendarDays, CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { AccountGate } from '../auth/AccountGate'
import { eventDate, eventIdPattern } from '../events/event-display'
import { notificationsKey, readNotifications, useMySeats, useSeatClock, type AttendeeSeat } from './seat-data'
import { SeatActions } from './SeatPanel'

const alertTitles:Record<string,string>={offer:'Seat offer',confirmed:'Registration confirmed',waitlisted:'Joined waitlist',accepted:'Offer accepted',expired:'Waitlist place expired',canceled:'Event canceled',reminder:'Upcoming event'}
type SeatView = 'overview' | 'events' | 'waitlist' | 'offers' | 'notifications'
const descriptions = {
  overview: { title: 'Attendee overview', text: 'Your upcoming events, waitlist places and seat offers.' },
  events: { title: 'My events', heading: 'No registrations yet', text: 'Keep track of your registrations, waitlist places and seat offers.' },
  waitlist: { title: 'Waiting-list status', heading: 'You’re not on a waitlist', text: 'See your position and any offers for events you’re waiting to attend.' },
  offers: { title: 'Seat offers', heading: 'No active seat offers', text: 'Accept a seat before its deadline, or decline it so the next attendee can get an offer.' },
  notifications: { title: 'Notifications', heading: 'No notifications yet', text: 'SeatRelay alerts you here when an event has a seat to offer you.' },
} as const

export function AttendeeSeats({ view }: { view: SeatView }) {
  return <AccountGate>{(user) => <SignedInSeats key={`${user.id}:${view}`} userId={user.id} view={view} />}</AccountGate>
}

const hasActiveOffer = (seat: AttendeeSeat, now: number) => Boolean(
  seat.event_status === 'published' && seat.offer_id && seat.offer_deadline && Date.parse(seat.offer_deadline) > now,
)

function SignedInSeats({ userId, view }: { userId: string; view: SeatView }) {
  const { title, text } = descriptions[view]
  const [params] = useSearchParams()
  const requested = params.get('event')?.toLowerCase() ?? ''
  const eventFilter = view === 'offers' && eventIdPattern.test(requested) ? requested : null
  const [accepted, setAccepted] = useState<AttendeeSeat | null>(null)
  const seats = useMySeats(userId)
  const current = seats.data ?? []
  const now = useSeatClock(
    current.map((seat) => (seat.event_status === 'published' && seat.offer_id ? seat.offer_deadline : null)),
    current.map((seat) => seat.starts_at),
  )
  const notifications = useQuery({
    queryKey: notificationsKey(userId),
    queryFn: () => readNotifications(userId),
    enabled: view === 'notifications',
    refetchInterval: 5_000,
    refetchOnWindowFocus: 'always',
  })
  const receipt=useMutation({
    mutationFn:async({id,kind}:{id:string;kind:string})=>{
      const {error}=await requireBackend().from(kind==='offer'?'notifications':'event_notices').update({is_read:true}).eq('id',id).select('id').single()
      if(error) throw error
    },
    onSuccess:async()=>{await notifications.refetch()}
  })
  const confirmedOffer = accepted && current.some((seat) => seat.registration_id === accepted.registration_id
    && seat.registration_status === 'confirmed' && seat.event_status === 'published') ? accepted : null
  const visible = current.filter((seat) => view === 'offers' ? hasActiveOffer(seat, now) && (!eventFilter || seat.event_id === eventFilter)
    : view === 'waitlist' ? seat.registration_status === 'waitlisted' : true)

  return (
    <div className="att-collection">
      <div className="att-collection-head">
        <div>
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
        {(view === 'overview' || view === 'events') && (
          <Link className="button button-primary" to="/events">Discover events <ArrowRight size={16} aria-hidden="true" /></Link>
        )}
      </div>

      {eventFilter && <Link className="att-back" to="/attendee/offers">View all offers</Link>}

      {confirmedOffer && (
        <div className="att-confirm-banner" role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            Your seat for {confirmedOffer.event_title} is confirmed.
          </span>
          <Link to={`/attendee/tickets?event=${confirmedOffer.event_id}`}>Open digital ticket</Link>
        </div>
      )}

      {seats.isPending || (view === 'notifications' && notifications.isPending) ? (
        <PageState kind="loading" title="Loading your seat activity…" />
      ) : seats.isError || (view === 'notifications' && notifications.isError) ? (
        <PageState
          kind="error"
          title="Couldn’t load your seat activity"
          action={
            <button
              type="button"
              className="button button-outline"
              onClick={() => {
                void seats.refetch()
                if (view === 'notifications') void notifications.refetch()
              }}
            >
              Try again
            </button>
          }
        />
      ) : view === 'overview' ? (
        <SeatOverview seats={current} now={now} />
      ) : view === 'notifications' ? (
        notifications.data?.length ? (
          <><p>{notifications.data.filter(n=>!n.is_read).length} unread in the latest {notifications.data.length} alerts</p>
          {receipt.isError && <p role="alert">Could not mark as read. Try again.</p>}
          <ul className="att-list">
            {notifications.data.map((notification) => {
              const seat = current.find(({ event_id }) => event_id === notification.event_id)
              const actionable = notification.offer_id && seat && seat.offer_id === notification.offer_id && hasActiveOffer(seat, now)
              return (
                <li className="att-listrow is-simple" key={notification.id}>
                  <div className="att-listrow-body">
                    <span className={`att-tag ${actionable ? 'is-amber' : 'is-gray'}`} style={{ width: 'fit-content' }}>
                      <Bell size={13} aria-hidden="true" /> {actionable ? 'Offer active' : notification.kind==='offer'?'Past alert':'Event update'}
                    </span>
                    {!notification.is_read && <button className="button button-outline" disabled={receipt.isPending} onClick={()=>receipt.mutate(notification)}>Mark as read</button>}
                    <h2>{alertTitles[notification.kind]} for {seat?.event_title ?? 'your event'}</h2>
                    <p className="att-meta">
                      <CalendarDays size={15} aria-hidden="true" />
                      <time dateTime={notification.created_at}>{eventDate(notification.created_at, seat?.timezone ?? 'Asia/Kolkata')}</time>
                    </p>
                  </div>
                  {notification.kind!=='offer' ? null : actionable
                    ? <Link to={`/attendee/offers?event=${seat.event_id}`} className="button button-primary">View current offers <ArrowRight size={15} aria-hidden="true" /></Link>
                    : <Link to="/attendee/events" className="button button-outline">Review your events <ArrowRight size={15} aria-hidden="true" /></Link>}
                </li>
              )
            })}
          </ul></>
        ) : (
          <div className="att-empty">
            <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
            <h2>{descriptions[view].heading}</h2>
            <p>{descriptions[view].text}</p>
            <Link className="button button-primary" to="/events">Discover events <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        )
      ) : visible.length ? (
        <ul className="att-list">
          {visible.map((seat, index) => {
            const frame = index % 3 === 0 ? '' : index % 3 === 1 ? 'p1' : 'p2'
            return (
              <li className="att-listrow" key={seat.registration_id}>
                <div className={`att-photo ${frame}`} aria-hidden="true" />
                <div className="att-listrow-body">
                  <h2>
                    {seat.event_status === 'published'
                      ? <Link to={`/events/${seat.event_id}`}>{seat.event_title}</Link>
                      : seat.event_title}
                  </h2>
                  <p className="att-meta">
                    <CalendarDays size={15} aria-hidden="true" />
                    <time dateTime={seat.starts_at}>{eventDate(seat.starts_at, seat.timezone)}</time>
                    <span>({seat.timezone})</span>
                  </p>
                  <SeatActions
                    userId={userId}
                    eventId={seat.event_id}
                    seat={seat}
                    now={now}
                    onAccepted={view === 'offers' ? () => setAccepted(seat) : undefined}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="att-empty">
          <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
          <h2>{eventFilter && !confirmedOffer ? 'No active offer for this event' : descriptions[view].heading}</h2>
          <p>{descriptions[view].text}</p>
          <Link className="button button-primary" to="/events">Discover events <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      )}
    </div>
  )
}

function SeatOverview({ seats, now }: { seats: AttendeeSeat[]; now: number }) {
  const next = seats.find((seat) => seat.event_status === 'published' && seat.registration_status === 'confirmed'
    && Date.parse(seat.starts_at) >= now)
  const waiting = seats.filter((seat) => seat.registration_status === 'waitlisted' && seat.queue_position !== null).length
  const offers = seats.filter((seat) => hasActiveOffer(seat, now)).length

  return (
    <div className="att-overview-grid">
      <section className="att-overview-card">
        <h2>Next confirmed event</h2>
        {next ? (
          <>
            <span className="att-tag is-green" style={{ width: 'fit-content' }}>Confirmed</span>
            <Link className="text-link" style={{ fontSize: 18 }} to={`/events/${next.event_id}`}>{next.event_title}</Link>
            <p className="att-meta">
              <CalendarDays size={15} aria-hidden="true" />
              <time dateTime={next.starts_at}>{eventDate(next.starts_at, next.timezone)}</time>
            </p>
            <Link className="button button-primary" to={`/attendee/tickets?event=${next.event_id}`}>Open digital ticket</Link>
          </>
        ) : (
          <p className="att-meta">No upcoming confirmed event.</p>
        )}
        <Link className="text-link" to="/attendee/events">Go to my events <ArrowRight size={15} aria-hidden="true" /></Link>
      </section>

      <section className="att-overview-card">
        <h2>Waitlists and offers</h2>
        <div className="att-stat-pair">
          <div className="att-stat-mini">
            <strong>{waiting}</strong>
            <span>{waiting === 1 ? 'waitlist place' : 'waitlist places'}</span>
          </div>
          <div className="att-stat-mini">
            <strong>{offers}</strong>
            <span>active {offers === 1 ? 'offer' : 'offers'}</span>
          </div>
        </div>
        <div className="account-actions">
          <Link className={`button ${offers ? 'button-primary' : 'button-outline'}`} to="/attendee/offers">Review seat offers</Link>
          <Link className="button button-outline" to="/attendee/waitlist">Check waiting-list status</Link>
        </div>
      </section>
    </div>
  )
}
