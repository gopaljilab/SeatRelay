import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, ScanLine } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageState } from '../../components/ui'
import { AccountGate } from '../auth/AccountGate'
import { eventDate } from '../events/event-display'
import { listOrganizations, organizationKey } from '../organizations/organization-data'
import { CameraQrScanner } from './CameraQrScanner'
import { listCheckInEvents, readCheckInCount, recordCheckIn, ticketCodePattern, type CheckInReceipt } from './ticket-data'

export function OrganizerCheckIn() {
  return (
    <>
      <div className="workspace-title"><div><h1>QR check-in</h1><p>Select a published event and scan an attendee’s ticket.</p></div></div>
      <AccountGate>{(user) => <AuthorizedCheckIn key={user.id} userId={user.id} />}</AccountGate>
    </>
  )
}

function AuthorizedCheckIn({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams()
  const organizations = useQuery({
    queryKey: organizationKey(userId),
    queryFn: () => listOrganizations(userId),
  })
  const manageable = organizations.data?.filter(({ access }) => access === 'owner' || access === 'organizer') ?? []
  const requestedOrganization = params.get('organization')
  const organization = requestedOrganization
    ? manageable.find(({ id }) => id === requestedOrganization) : manageable[0]
  const events = useQuery({
    queryKey: ['private', userId, 'check-in-events', organization?.id],
    queryFn: () => listCheckInEvents(organization!.id),
    enabled: Boolean(organization),
  })

  if (organizations.isPending) return <PageState kind="loading" title="Loading organizations…" />
  if (organizations.isError) return <PageState kind="error" title="Couldn’t load your organizations"
    action={<button className="button button-outline" type="button" onClick={() => void organizations.refetch()}>Try again</button>} />
  if (!manageable.length) return <PageState kind="empty" title="Organizer access required"
    action={<Link className="button button-outline" to="/organizer/settings">Organization settings</Link>}>
    An organization owner or delegated organizer can check in attendees for that organization.
  </PageState>
  if (!organization) return <PageState kind="empty" title="Organization unavailable"
    action={<button className="button button-outline" type="button" onClick={() => setParams({})}>Choose an organization</button>} />

  const requestedEvent = params.get('event')
  const event = requestedEvent ? events.data?.find(({ id }) => id === requestedEvent) : events.data?.[0]
  return (
    <>
      <div className="panel account-panel check-in-context">
        <div className="field">
          <label htmlFor="check-in-organization">Organization</label>
          <select id="check-in-organization" value={organization.id}
            onChange={(change) => setParams({ organization: change.target.value })}>
            {manageable.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        {!!events.data?.length && <div className="field">
          <label htmlFor="check-in-event">Event</label>
          <select id="check-in-event" value={event?.id ?? ''}
            onChange={(change) => setParams({ organization: organization.id, event: change.target.value })}>
            {!event && <option value="" disabled>Choose a published event</option>}
            {events.data?.map((item) => <option key={item.id} value={item.id}>{item.title} · {eventDate(item.starts_at, item.timezone)}</option>)}
          </select>
        </div>}
      </div>
      {events.isPending ? <PageState kind="loading" title="Loading published events…" />
        : events.isError ? <PageState kind="error" title="Couldn’t load published events"
          action={<button type="button" className="button button-outline" onClick={() => void events.refetch()}>Try again</button>} />
        : !event ? <PageState kind="empty" title={requestedEvent ? 'Event unavailable for check-in' : 'No published events'}
          action={<Link className="button button-outline" to="/organizer/events">Manage events</Link>} />
        : <CheckInDesk key={event.id} userId={userId} eventId={event.id} timezone={event.timezone} />}
    </>
  )
}

function CheckInDesk({ userId, eventId, timezone }: { userId: string; eventId: string; timezone: string }) {
  const [code, setCode] = useState('')
  const [camera, setCamera] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [readingImage, setReadingImage] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<CheckInReceipt | null>(null)
  const busy = useRef(false)
  const active = useRef(false)
  const queryClient = useQueryClient()
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const count = useQuery({
    queryKey: ['private', userId, 'check-in-count', eventId],
    queryFn: () => readCheckInCount(eventId),
    refetchInterval: 5_000,
  })

  const redeem = useCallback(async (input: string) => {
    if (!active.current || busy.current) return
    setCamera(false)
    setReceipt(null)
    const normalized = input.trim()
    if (!ticketCodePattern.test(normalized)) {
      setError('This code isn’t a SeatRelay ticket. Scan a ticket QR or enter its full code.')
      return
    }
    busy.current = true
    setProcessing(true)
    setError('')
    try {
      const next = await recordCheckIn(eventId, normalized)
      setReceipt(next)
      setCode('')
      void queryClient.invalidateQueries({ queryKey: ['private', userId, 'check-in-count', eventId] })
      if (next.outcome === 'checked_in') {
        void queryClient.invalidateQueries({ queryKey: ['private', userId, 'seat-allocation', eventId] })
        void queryClient.invalidateQueries({ queryKey: ['private', userId, 'organizer-analytics'] })
      }
    } catch {
      setError('Couldn’t verify the ticket. Try scanning it again.')
    } finally {
      busy.current = false
      setProcessing(false)
    }
  }, [eventId, queryClient, userId])

  async function readImage(change: ChangeEvent<HTMLInputElement>) {
    const image = change.currentTarget.files?.[0]
    change.currentTarget.value = ''
    if (!image || busy.current) return
    setReceipt(null)
    if (image.size > 8 * 1024 * 1024) {
      setError('Choose a QR image smaller than 8 MB.')
      return
    }
    setCamera(false)
    setError('')
    setReadingImage(true)
    const url = URL.createObjectURL(image)
    try {
      const { decodeTicketImage } = await import('./qr-decoder')
      const decoded = await decodeTicketImage(url)
      if (decoded === null) {
        if (active.current) setError('Choose a QR image at or below 16 megapixels.')
      } else await redeem(decoded)
    } catch {
      if (active.current) setError('Couldn’t read a QR code in that image. Try a sharper image or enter the code.')
    } finally {
      URL.revokeObjectURL(url)
      if (active.current) setReadingImage(false)
    }
  }

  return (
    <div className="org-checkin-grid">
      <section className="panel dashboard-panel" aria-labelledby="ticket-scanner">
        <div className="org-panel-head">
          <h2 id="ticket-scanner">Scan a QR ticket</h2>
          {count.data !== undefined && <span className="org-badge is-green">Checked in · {count.data.total}</span>}
        </div>
        <div className="org-scanner-well">
          {camera ? (
            <CameraQrScanner onRead={redeem} onClose={() => setCamera(false)} />
          ) : (
            <>
              <ScanLine size={64} strokeWidth={1.3} className="org-scan-icon" aria-hidden="true" />
              <h3>Ready to scan</h3>
              <p>Point the camera at an attendee’s QR ticket, upload a QR image, or enter the code below.</p>
              <button className="button button-primary" type="button" disabled={processing || readingImage}
                onClick={() => { setError(''); setCamera(true) }}><Camera size={16} aria-hidden="true" /> Start camera</button>
            </>
          )}
        </div>
        <div className="field" style={{ marginTop: 18 }}>
          <label htmlFor="ticket-image">Open QR image</label>
          <input id="ticket-image" type="file" accept="image/*" disabled={readingImage || processing}
            onChange={(change) => void readImage(change)} />
        </div>
        <form className="check-in-code" style={{ marginTop: 14 }} onSubmit={(event) => { event.preventDefault(); void redeem(code) }}>
          <div className="field">
            <label htmlFor="check-in-code">Ticket code</label>
            <input id="check-in-code" type="text" autoComplete="off" spellCheck={false} maxLength={100}
              value={code} onChange={(event) => setCode(event.target.value)} />
          </div>
          <button className="button button-primary" type="submit" disabled={processing || readingImage || !code.trim()}>
            <ScanLine size={16} aria-hidden="true" /> Verify ticket
          </button>
        </form>
        {(processing || readingImage) && <p role="status" style={{ marginTop: 12 }}>Verifying ticket…</p>}
        {error && <p role="alert" className="field-error" style={{ marginTop: 12 }}>{error}</p>}
        {receipt && <div style={{ marginTop: 14 }}><Receipt receipt={receipt} timezone={timezone} /></div>}
      </section>

      <section className="panel dashboard-panel" aria-labelledby="checkin-status-title">
        <div className="org-panel-head">
          <h2 id="checkin-status-title">Door status</h2>
          <span className="org-badge is-gray">{timezone}</span>
        </div>
        <dl className="org-submetrics is-single" style={{ marginBottom: 14 }}>
          <div className="org-submetric">
            <dt>Recorded check-ins</dt>
            <dd>{count.data?.total ?? '—'}</dd>
          </div>
        </dl>
        {count.isError && <p role="alert">Could not refresh admission history.</p>}
        {!!count.data?.recent.length && <details><summary>Latest admissions</summary>
          <ol>{count.data.recent.map(entry=><li key={entry.id}><time dateTime={entry.checked_in_at}>{eventDate(entry.checked_in_at,timezone)}</time></li>)}</ol>
        </details>}
        <p className="org-panel-note" style={{ marginTop: 0 }}>
          Duplicate scans are detected automatically. Individual attendee names appear in the verification receipt upon scan; a named expected-arrivals roster is not yet exposed by the backend API.
        </p>
        <Link className="button button-outline" style={{ marginTop: 16, width: '100%' }} to={`/organizer/events/${eventId}/activity`}>
          View seat allocation
        </Link>
      </section>
    </div>
  )
}

const rejectionText = {
  forbidden: 'You don’t have organizer access for this event.',
  invalid_ticket: 'This ticket is invalid for the selected event.',
  revoked_ticket: 'This ticket is no longer active.',
  event_unavailable: 'Check-in is unavailable for this event.',
}

function Receipt({ receipt, timezone }: { receipt: CheckInReceipt; timezone: string }) {
  if (receipt.outcome === 'checked_in' || receipt.outcome === 'already_checked_in') {
    return (
      <div className="check-in-receipt" role="status">
        <h3>{receipt.outcome === 'checked_in' ? 'Checked in' : 'Already checked in'}</h3>
        <p>{receipt.attendee_name}</p>
        <time dateTime={receipt.checked_in_at}>{eventDate(receipt.checked_in_at, timezone)}</time>
      </div>
    )
  }
  return <p role="alert" className="field-error">{rejectionText[receipt.outcome]}</p>
}
