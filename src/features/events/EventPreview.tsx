import { Temporal } from '@js-temporal/polyfill'
import { CalendarDays, Clock3, MapPin, Users, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { categoryLabel, eventStamp } from './event-display'
import type { EventFormFields } from './event-form'

function coverClass(category: string) {
  if (category === 'hackathon') return 'is-hackathon'
  if (category === 'workshop') return 'is-p1'
  if (category === 'conference' || category === 'other') return 'is-p2'
  return 'is-p0'
}

function safeInstant(value: string, timezone: string) {
  if (!value || !timezone || /^[+-]/.test(timezone.trim())) return null
  try {
    return Temporal.PlainDateTime.from(value)
      .toZonedDateTime(timezone.trim(), { disambiguation: 'reject' })
      .toInstant().toString()
  } catch {
    return null
  }
}

function safeFormat(instant: string | null, timezone: string) {
  if (!instant) return null
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone.trim(),
    }).format(new Date(instant))
  } catch {
    return null
  }
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'SR'
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
}

export function EventCover({ image, category, instant, timezone, showCaption }: {
  image?: string
  category: string
  instant?: string | null
  timezone?: string
  showCaption?: boolean
}) {
  let stamp: { day: string; month: string } | null = null
  if (instant && timezone && !/^[+-]/.test(timezone.trim())) {
    try {
      stamp = eventStamp(instant, timezone.trim())
    } catch {
      stamp = null
    }
  }
  return (
    <div style={image?{backgroundImage:`url(data:image/jpeg;base64,${image})`,backgroundSize:"cover"}:undefined} className={`ev-cover ${coverClass(category)}`} aria-hidden="true">
      {stamp && (
        <div className="ev-cover-stamp">
          <small>{stamp.month}</small>
          <strong>{stamp.day}</strong>
        </div>
      )}
      {showCaption && !image && <span className="ev-cover-caption">Decorative artwork</span>}
    </div>
  )
}

export function EventPreviewCard({ values, organizationName, expanded = false, paused = false }: {
  values: EventFormFields
  organizationName: string
  expanded?: boolean
  paused?: boolean
}) {
  const timezone = values.timezone?.trim() || 'Asia/Kolkata'
  const startInstant = safeInstant(values.starts_at, timezone)
  const startText = safeFormat(startInstant, timezone)
  const closeText = safeFormat(safeInstant(values.registration_closes_at, timezone), timezone)
  const hasCapacity = Number.isInteger(values.capacity) && values.capacity >= 1
  const hasWindow = Number.isInteger(values.offer_window_minutes) && values.offer_window_minutes >= 1 && values.offer_window_minutes <= 1440
  const title = values.title?.trim() || 'Untitled event'
  const location = [values.venue?.trim(), values.city?.trim()].filter(Boolean).join(', ') || 'Venue and city pending'
  const description = values.description?.trim()

  return (
    <div className="ev-preview-card">
      <EventCover image={values.cover_jpeg} category={values.category} instant={startInstant} timezone={timezone} showCaption />
      <div className="ev-preview-body">
        <div className="ev-preview-meta-top">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="ev-tag">{categoryLabel(values.category)}</span>
            {paused && <span className="ev-tag is-amber">Registration paused</span>}
          </div>
          <span className="ev-preview-cap">{hasCapacity ? `${values.capacity.toLocaleString('en-IN')} seats` : 'Capacity pending'}</span>
        </div>
        <p className="ev-preview-title" aria-hidden={!expanded}>{title}</p>
        {expanded && description && <p className="ev-preview-desc">{description}</p>}
        <div className="ev-meta-row">
          <CalendarDays size={16} aria-hidden="true" />
          <span>{startText ? `${startText} (${timezone})` : 'Add event start date and time'}</span>
        </div>
        {closeText && (
          <div className="ev-meta-row">
            <Clock3 size={16} aria-hidden="true" />
            <span>Registration closes {closeText}</span>
          </div>
        )}
        <div className="ev-meta-row">
          <MapPin size={16} aria-hidden="true" />
          <span>{location}</span>
        </div>
        <div className="ev-meta-row">
          <Users size={16} aria-hidden="true" />
          <span>{hasWindow ? `FIFO waitlist · ${values.offer_window_minutes}-min offers · QR check-in` : 'FIFO waitlist & QR check-in'}</span>
        </div>
        <div className="ev-host-row">
          <span className="ev-host-avatar" aria-hidden="true">{initials(organizationName)}</span>
          <div>
            <small>Hosted by</small>
            <strong>{organizationName || 'Your organization'}</strong>
          </div>
        </div>
      </div>
    </div>
  )
}

export function EventDialog({ title, onClose, returnFocusRef, children, footer }: {
  title: string
  onClose: () => void
  returnFocusRef?: { current: HTMLElement | null }
  children: ReactNode
  footer?: ReactNode
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = `ev-dialog-title-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const explicitReturn = returnFocusRef?.current ?? null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const node = dialogRef.current
    const focusables = () => Array.from(
      node?.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
      ) ?? [],
    )
    focusables()[0]?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusables()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      const target = explicitReturn ?? previousFocus
      target?.focus()
    }
  }, [onClose, returnFocusRef])

  return (
    <div className="ev-modal-backdrop" role="presentation" onClick={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <div ref={dialogRef} className="ev-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="ev-dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="ev-dialog-close" aria-label="Close dialog" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
        {footer && <div className="ev-dialog-foot">{footer}</div>}
      </div>
    </div>
  )
}
