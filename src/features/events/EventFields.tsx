import type { ChangeEvent } from 'react'
import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { eventCategories } from './event-display'
import type { EventFormFields } from './event-form'

export type EventFieldSection = 'all' | 'basics' | 'schedule' | 'registration'

export function EventFields({ register, errors, disabled, section = 'all', onFieldChange }: {
  register: UseFormRegister<EventFormFields>
  errors: FieldErrors<EventFormFields>
  disabled: boolean
  section?: EventFieldSection
  onFieldChange?: (name: keyof EventFormFields, value: string | number) => void
}) {
  function attributes(name: keyof EventFormFields) {
    const isNumber = name === 'capacity' || name === 'offer_window_minutes'
    const registered = register(name, isNumber ? { valueAsNumber: true } : undefined)
    return {
      id: `event-${name}`,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? `event-${name}-error` : undefined,
      ...registered,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        void registered.onChange(event)
        if (!onFieldChange) return
        if (isNumber) {
          const raw = event.currentTarget.value
          onFieldChange(name, raw === '' ? Number.NaN : Number(raw))
        } else {
          onFieldChange(name, event.currentTarget.value)
        }
      },
    }
  }

  function errorText(name: keyof EventFormFields) {
    const error = errors[name]
    return error?.message && <p className="ev-error" id={`event-${name}-error`}>{error.message}</p>
  }

  const showBasics = section === 'all' || section === 'basics'
  const showSchedule = section === 'all' || section === 'schedule'
  const showRegistration = section === 'all' || section === 'registration'

  return (
    <fieldset className={section === 'all' ? 'event-fields' : 'ev-fieldset'} disabled={disabled}>
      <legend className={section === 'all' ? undefined : 'ev-sr-only'}>
        {section === 'basics' ? 'Event basics'
          : section === 'schedule' ? 'Date and location'
            : section === 'registration' ? 'Registration settings'
              : 'Event details'}
      </legend>

      {showBasics && (
        <>
          <div className="ev-field">
            <label htmlFor="event-title">Event title</label>
            <input maxLength={120} placeholder="e.g. Bengaluru Developer Meetup" {...attributes('title')} />
            {errorText('title')}
          </div>

          <div className="ev-field">
            <label htmlFor="event-visibility">Visibility</label>
            <select {...attributes('visibility')}>
              <option value="public">Public · listed in discovery</option>
              <option value="unlisted">Unlisted · anyone with the link</option>
            </select>
            {errorText('visibility')}
          </div>
          <div className="ev-field">
            <label htmlFor="event-category">Category</label>
            <select {...attributes('category')}>
              {Object.entries(eventCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {errorText('category')}
          </div>

          <div className="ev-field">
            <label htmlFor="event-description">Description</label>
            <textarea rows={5} maxLength={4000} placeholder="Share what attendees can expect, who should join, and any check-in notes." {...attributes('description')} />
            {errorText('description')}
          </div>
        </>
      )}

      {showSchedule && (
        <>
          <div className="ev-field">
            <label htmlFor="event-timezone">Event time zone</label>
            <input maxLength={100} placeholder="e.g. Asia/Kolkata or UTC" {...attributes('timezone')} />
            <p className="ev-hint">Enter dates and times in the event time zone, using a named IANA zone such as Asia/Kolkata.</p>
            {errorText('timezone')}
          </div>

          <div className="ev-field">
            <label htmlFor="event-starts_at">Event start</label>
            <input type="datetime-local" {...attributes('starts_at')} />
            {errorText('starts_at')}
          </div>

          <div className="ev-duo">
            <div className="ev-field">
              <label htmlFor="event-registration_closes_at">Registration closes</label>
              <input type="datetime-local" {...attributes('registration_closes_at')} />
              {errorText('registration_closes_at')}
            </div>

            <div className="ev-field">
              <label htmlFor="event-confirmation_deadline">Confirmation deadline</label>
              <input type="datetime-local" {...attributes('confirmation_deadline')} />
              {errorText('confirmation_deadline')}
            </div>
          </div>

          <div className="ev-duo">
            <div className="ev-field">
              <label htmlFor="event-venue">Venue</label>
              <input maxLength={140} placeholder="e.g. Indiranagar Hall" {...attributes('venue')} />
              {errorText('venue')}
            </div>

            <div className="ev-field">
              <label htmlFor="event-city">City</label>
              <input maxLength={100} placeholder="e.g. Bengaluru" {...attributes('city')} />
              {errorText('city')}
            </div>
          </div>
        </>
      )}

      {showRegistration && (
        <div className="ev-duo">
          <div className="ev-field">
            <label htmlFor="event-capacity">Capacity</label>
            <input type="number" min={1} max={100_000} inputMode="numeric" {...attributes('capacity')} />
            <p className="ev-hint">Whole numbers from 1 to 100,000. Cannot undercut active bookings or holds.</p>
            {errorText('capacity')}
          </div>

          <div className="ev-field">
            <label htmlFor="event-offer_window_minutes">Offer window (minutes)</label>
            <input type="number" min={1} max={1440} inputMode="numeric" {...attributes('offer_window_minutes')} />
            <p className="ev-hint">How long a waitlisted attendee has to accept (1–1,440 min), capped by confirmation deadline.</p>
            {errorText('offer_window_minutes')}
          </div>
        </div>
      )}
    </fieldset>
  )
}
