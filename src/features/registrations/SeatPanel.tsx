import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Clock3 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAuthSession } from '../auth/session'
import { eventDate } from '../events/event-display'
import { myTicketsKey } from '../tickets/ticket-data'
import { canManageEvent, eventManagementKey, mySeatKey, notificationsKey, seatAction, useMySeats, useSeatClock } from './seat-data'
import type { AttendeeSeat, SeatAction } from './seat-data'

const seatMessages: Record<string, string> = {
  confirmed: 'Your seat is confirmed.',
  waitlisted: 'You’re on the waitlist.',
  canceled: 'Your registration has been canceled.',
  expired: 'Your seat offer or waitlist entry has expired.',
  registration_closed: 'Registration for this event is closed.',
  registration_paused: 'Registration is currently paused by the organizer.',
  verification_required: 'Verify your email before registering.',
  offer_unavailable: 'This seat offer is no longer available.',
  event_unavailable: 'This event is no longer available.',
  event_started: 'This event has started, so the registration can no longer be canceled.',
  event_staff: 'You manage this event. Attendee registration is reserved for guests.',
  not_registered: 'No registration was found for your account.',
  already_checked_in: 'You’ve already checked in. Your registration remains confirmed.',
}

export function EventRegistration({ eventId, registrationClosesAt, registrationPaused = false }: {
  eventId: string
  registrationClosesAt: string
  registrationPaused?: boolean
}) {
  const session = useAuthSession()
  const userId = session.data?.user.id
  const seats = useMySeats(userId, eventId)
  const management = useQuery({
    queryKey: eventManagementKey(userId ?? '', eventId),
    queryFn: () => canManageEvent(eventId),
    enabled: Boolean(userId),
    refetchInterval: 15_000,
  })
  const registration = seats.data?.[0]
  const now = useSeatClock(
    [registration?.offer_id ? registration.offer_deadline : null],
    [registrationClosesAt, registration?.starts_at],
  )
  const open = Date.parse(registrationClosesAt) > now

  return (
    <section className="panel account-panel seat-panel" aria-labelledby="seat-registration-title">
      <h2 id="seat-registration-title">Registration</h2>
      {session.isPending ? <p role="status">Checking your session…</p>
        : !userId ? registrationPaused
          ? <p className="att-offer-note">Registration is currently paused by the organizer.</p>
          : open
            ? <Link className="button button-primary" style={{ width: '100%', justifyContent: 'center' }} to={`/sign-in?next=${encodeURIComponent(`/events/${eventId}`)}`}>Sign in to register</Link>
            : <p className="att-offer-note">Registration is closed.</p>
        : seats.isPending || management.isPending ? <p role="status">Checking your registration…</p>
        : seats.isError || management.isError ? <div role="alert"><p>Couldn’t load your registration.</p>
          <button className="button button-outline" type="button" onClick={() => { void seats.refetch(); void management.refetch() }}>Try again</button></div>
        : <>
          {management.data && <div className="att-offer-note" style={{ marginBottom: 12 }}>
            <p><strong>You manage this event.</strong> Attendee registration is reserved for guests.</p>
            <Link className="button button-outline" style={{ marginTop: 10, width: '100%', justifyContent: 'center' }} to={`/organizer/events/${eventId}/edit`}>Manage this event</Link>
          </div>}
          {(!management.data || registration) && <SeatActions userId={userId} eventId={eventId} seat={registration} registrationOpen={open} registrationPaused={registrationPaused} now={now} />}
        </>}
    </section>
  )
}

export function SeatActions({ userId, eventId, seat, registrationOpen = false, registrationPaused = false, now, onAccepted }: {
  userId: string
  eventId: string
  seat?: AttendeeSeat
  registrationOpen?: boolean
  registrationPaused?: boolean
  now: number
  onAccepted?: () => void
}) {
  const cache = useQueryClient()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const mutation = useMutation({
    mutationFn: (action: SeatAction) => seatAction(eventId, action, seat?.offer_id),
    onSuccess: async (result, action) => {
      setConfirmCancel(false)
      if (result === 'confirmed' && action === 'accept_offer') onAccepted?.()
      if (result === 'event_staff') void cache.invalidateQueries({ queryKey: eventManagementKey(userId, eventId) })
      await Promise.all([
        cache.invalidateQueries({ queryKey: mySeatKey(userId) }),
        cache.invalidateQueries({ queryKey: notificationsKey(userId) }),
        cache.invalidateQueries({ queryKey: ['private', userId, 'seat-allocation', eventId] }),
        cache.invalidateQueries({ queryKey: myTicketsKey(userId) }),
      ])
    },
  })
  const canCancel = seat?.event_status === 'published' && Date.parse(seat.starts_at) > now
    && (seat.registration_status === 'confirmed' || seat.registration_status === 'waitlisted')
  const hasOffer = Boolean(seat?.offer_id && seat.offer_deadline)
  const offerElapsed = seat?.offer_deadline ? Date.parse(seat.offer_deadline) <= now : false
  const secondsLeft = seat?.offer_deadline ? Math.max(0, Math.ceil((Date.parse(seat.offer_deadline) - now) / 1_000)) : 0
  const outcome = mutation.data ? seatMessages[mutation.data] : undefined
  const status = !seat ? null : seat.event_status === 'canceled' ? 'This event has been canceled.'
    : hasOffer ? offerElapsed ? 'The offer deadline has passed.' : 'A seat is available for you.'
    : seat.registration_status === 'waitlisted' && seat.queue_position
      ? `You’re number ${seat.queue_position} on the waitlist.`
      : seatMessages[seat.registration_status]

  const badgeTone = !seat ? '' : seat.event_status === 'canceled' ? 'is-gray'
    : hasOffer ? 'is-amber'
    : seat.registration_status === 'confirmed' ? 'is-green'
    : seat.registration_status === 'waitlisted' ? ''
    : 'is-gray'
  const badgeText = !seat ? '' : seat.event_status === 'canceled' ? 'Event canceled'
    : hasOffer ? offerElapsed ? 'Offer expired' : 'Seat offered'
    : seat.registration_status === 'confirmed' ? 'Confirmed'
    : seat.registration_status === 'waitlisted' ? 'On waitlist'
    : seat.registration_status === 'canceled' ? 'Canceled'
    : 'Expired'

  return (
    <div className="seat-actions">
      {seat && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`att-tag ${badgeTone}`}>{badgeText}</span>
          {status && <p role="status" style={{ margin: 0, fontWeight: 600 }}>{status}</p>}
        </div>
      )}

      {seat?.registration_status === 'waitlisted' && seat.queue_position && !hasOffer && (
        <div className="att-count">
          <span>Waitlist position</span>
          <strong>#{seat.queue_position}</strong>
        </div>
      )}

      {hasOffer && seat?.offer_deadline && (
        <>
          <div className="att-count is-offer">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Clock3 size={16} aria-hidden="true" />
              {offerElapsed ? 'Offer expired' : 'Time left to accept'}
            </span>
            {secondsLeft > 0 ? (
              <span className="offer-countdown" role="timer" aria-label="Time left to accept">
                {Math.floor(secondsLeft / 60)}m {String(secondsLeft % 60).padStart(2, '0')}s left
              </span>
            ) : <strong>0m 00s</strong>}
          </div>
          <p className="att-offer-note">
            Accept by <time dateTime={seat.offer_deadline}>{eventDate(seat.offer_deadline, seat.timezone)}</time> ({seat.timezone}). A seat held for an offer is not a ticket until you accept it.
          </p>
        </>
      )}

      {seat?.registration_status === 'confirmed' && seat.event_status === 'published' && (
        <Link className="button button-outline" to={`/attendee/tickets?event=${eventId}`}>
          Open digital ticket <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}

      {!seat && (registrationPaused
        ? <p className="att-offer-note">Registration is currently paused by the organizer.</p>
        : registrationOpen
          ? <>
            <button type="button" className="button button-primary" disabled={mutation.isPending}
              onClick={() => mutation.mutate('register')}>{mutation.isPending ? 'Registering…' : 'Register for this event'}</button>
            <p className="att-offer-note">If all seats are held, we’ll add you to the waitlist.</p>
          </>
          : <p className="att-offer-note">Registration is closed.</p>)}

      {hasOffer && !offerElapsed && !confirmCancel && (
        <div className="account-actions">
          <button type="button" className="button button-primary" disabled={mutation.isPending} onClick={() => mutation.mutate('accept_offer')}>
            {mutation.isPending ? 'Confirming…' : 'Accept seat'}
          </button>
          <button type="button" className="button button-outline" disabled={mutation.isPending} onClick={() => mutation.mutate('decline_offer')}>
            Decline seat
          </button>
        </div>
      )}

      {canCancel && !hasOffer && (
        confirmCancel ? (
          <div className="att-cancel-box" role="region" aria-label="Confirm cancellation">
            <div>
              <strong>{seat.event_title}</strong>
              <p>Canceling releases your place. You can register once per event.</p>
            </div>
            <div className="account-actions">
              <button className="button button-danger" type="button" disabled={mutation.isPending} onClick={() => mutation.mutate('cancel')}>
                {mutation.isPending ? 'Canceling…' : 'Confirm cancellation'}
              </button>
              <button className="button button-outline" type="button" disabled={mutation.isPending} onClick={() => setConfirmCancel(false)}>
                Keep registration
              </button>
            </div>
          </div>
        ) : (
          <button className="button button-outline" type="button" disabled={mutation.isPending} onClick={() => setConfirmCancel(true)}>
            {seat?.registration_status === 'waitlisted' ? 'Leave waitlist' : 'Cancel registration'}
          </button>
        )
      )}

      {outcome && (!seat || !['confirmed', 'waitlisted', 'canceled', 'expired'].includes(mutation.data ?? '')) &&
        <p role="status" className="form-hint">{outcome}</p>}
      {mutation.isError && <p role="alert" className="field-error">Couldn’t update this registration. Try again.</p>}
    </div>
  )
}
