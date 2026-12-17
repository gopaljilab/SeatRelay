import { ArrowUpRight, CalendarDays, CheckCircle2, Copy, QrCode } from 'lucide-react'
import QRCode from 'qrcode'
import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { AccountGate } from '../auth/AccountGate'
import { eventDate, eventIdPattern } from '../events/event-display'
import { readTicketCode, useMyTickets, type AttendeeTicket } from './ticket-data'

export function AttendeeTickets() {
  return <AccountGate>{(user) => <TicketList key={user.id} userId={user.id} userEmail={user.email ?? ''} />}</AccountGate>
}

function TicketList({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [params] = useSearchParams()
  const requested = params.get('event')?.toLowerCase() ?? ''
  const eventId = eventIdPattern.test(requested) ? requested : null
  const tickets = useMyTickets(userId)
  const visible = tickets.data?.filter((ticket) => !eventId || ticket.event_id === eventId) ?? []
  const attendeeLabel = userEmail ? userEmail.split('@')[0] : 'Registered attendee'

  return (
    <div className="att-collection">
      <div className="att-collection-head">
        <div>
          <h1>Digital tickets</h1>
          <p>Show your event QR code to an organizer at check-in.</p>
        </div>
      </div>

      {eventId && <Link className="att-back" to="/attendee/tickets">View all tickets</Link>}

      {tickets.isPending ? (
        <PageState kind="loading" title="Loading tickets…" />
      ) : tickets.isError ? (
        <PageState
          kind="error"
          title="Couldn’t load tickets"
          action={<button type="button" className="button button-outline" onClick={() => void tickets.refetch()}>Try again</button>}
        />
      ) : visible.length === 0 ? (
        <div className="att-empty">
          <img src="/auditorium.png" width={640} height={426} alt="" decoding="async" />
          <h2>{eventId ? 'No ticket for this event' : 'No tickets yet'}</h2>
          <p>A ticket appears after your registration is confirmed.</p>
          <Link className="button button-primary" to={eventId ? '/attendee/events' : '/events'}>
            {eventId ? 'Go to my events' : 'Discover events'} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <ul className="att-ticket-list" aria-label="Your tickets">
          {visible.map((ticket) => (
            <TicketCard key={`${ticket.ticket_id}:${ticket.ticket_status}`} ticket={ticket} attendeeLabel={attendeeLabel} />
          ))}
        </ul>
      )}
    </div>
  )
}

function TicketCard({ ticket, attendeeLabel }: { ticket: AttendeeTicket; attendeeLabel: string }) {
  const qrPanelId = useId()
  const [qr, setQr] = useState<{ code: string; image: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [copyMessage, setCopyMessage] = useState('')
  const ready = ticket.ticket_status === 'ready'

  async function openQr() {
    if (loading) return
    setLoading(true)
    setError(false)
    setCopyMessage('')
    try {
      const code = await readTicketCode(ticket.ticket_id)
      const image = await QRCode.toDataURL(code, { scale: 8, margin: 4, errorCorrectionLevel: 'M' })
      setQr({ code, image })
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopyMessage('Ticket code copied.')
    } catch {
      setCopyMessage('Select the ticket code to copy it.')
    }
  }

  return (
    <li className="att-pass">
      <div className="att-pass-body">
        <div className="att-pass-top">
          <span className={`att-tag ${ready ? 'is-green' : 'is-gray'}`}>
            {ready && <CheckCircle2 size={14} aria-hidden="true" />}
            {ready ? 'Ready to scan' : ticket.checked_in_at ? 'Checked in' : 'Inactive'}
          </span>
          <span className="att-admit">Admit one</span>
        </div>

        <h2>{ticket.event_title}</h2>

        <div className="att-facts" style={{ margin: 0 }}>
          <div className="att-fact">
            <span className="att-fact-icon" aria-hidden="true"><CalendarDays size={20} /></span>
            <div>
              <strong><time dateTime={ticket.starts_at}>{eventDate(ticket.starts_at, ticket.timezone)}</time></strong>
              <small>{ticket.timezone}</small>
            </div>
          </div>
        </div>

        {ticket.checked_in_at && (
          <p className="att-offer-note">
            Admitted at <time dateTime={ticket.checked_in_at}>{eventDate(ticket.checked_in_at, ticket.timezone)}</time>.
          </p>
        )}

        <div className="att-pass-owner">
          <div>
            <small>Attendee</small>
            <strong>{attendeeLabel}</strong>
          </div>
          <div style={{ textAlign: 'right' }}>
            <small>Admission</small>
            <strong>General admission</strong>
          </div>
        </div>
      </div>

      <div className="att-pass-stub">
        <h3>{ready ? 'Show at check-in' : ticket.checked_in_at ? 'Ticket used' : 'Unavailable'}</h3>

        {ready && (
          <button
            className="button button-primary"
            style={{ width: '100%', justifyContent: 'center' }}
            type="button"
            aria-expanded={Boolean(qr)}
            aria-controls={qrPanelId}
            onClick={() => { if (qr) setQr(null); else void openQr() }}
            aria-disabled={loading}
          >
            <QrCode size={16} aria-hidden="true" />
            {loading ? 'Loading ticket…' : qr ? 'Hide QR ticket' : 'Show QR ticket'}
          </button>
        )}

        {ready && (
          <div id={qrPanelId} hidden={!qr} className="att-qr-panel">
            {qr && (
              <>
                <div className="att-qr-frame">
                  <img alt={`Admission QR code for ${ticket.event_title}`} src={qr.image} width={304} height={304} />
                </div>
                <p className="att-stub-note">Present this code at check-in. Keep it private until you arrive.</p>
                <label className="field">
                  <span>Manual ticket code</span>
                  <input readOnly value={qr.code} autoComplete="off" />
                </label>
                <button className="button button-outline" style={{ width: '100%', justifyContent: 'center' }} type="button" onClick={() => void copyCode(qr.code)}>
                  <Copy size={15} aria-hidden="true" /> Copy code
                </button>
                {copyMessage && <p role="status" className="att-stub-note">{copyMessage}</p>}
              </>
            )}
          </div>
        )}

        {!ready && (
          <p className="att-stub-note">
            {ticket.checked_in_at ? 'This pass has already been checked in.' : 'This ticket is no longer active.'}
          </p>
        )}

        {error && <p className="field-error" role="alert">Couldn’t open this ticket. Check its current status and try again.</p>}
      </div>
    </li>
  )
}
