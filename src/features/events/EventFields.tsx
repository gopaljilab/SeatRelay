import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { eventCategories } from './event-display'
import type { EventFormFields } from './event-form'

const textFields = [
  { name: 'title', label: 'Event title', limit: 120 },
  { name: 'venue', label: 'Venue', limit: 140 },
  { name: 'city', label: 'City', limit: 100 },
  { name: 'timezone', label: 'Event time zone', limit: 100 },
] as const

const dateFields = [
  { name: 'starts_at', label: 'Event start' },
  { name: 'registration_closes_at', label: 'Registration closes' },
  { name: 'confirmation_deadline', label: 'Confirmation deadline' },
] as const

export function EventFields({ register, errors, disabled }: {
  register: UseFormRegister<EventFormFields>
  errors: FieldErrors<EventFormFields>
  disabled: boolean
}) {
  function attributes(name: keyof EventFormFields) {
    return {
      id: `event-${name}`,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? `event-${name}-error` : undefined,
      ...register(name, name === 'capacity' ? { valueAsNumber: true } : undefined),
    }
  }
  function errorText(name: keyof EventFormFields) {
    const error = errors[name]
    return error?.message && <p className="field-error" id={`event-${name}-error`}>{error.message}</p>
  }

  return (
    <fieldset className="event-fields" disabled={disabled}>
      <legend>Event details</legend>
      {textFields.map(({ name, label, limit }) => (
        <div className="field" key={name}><label htmlFor={`event-${name}`}>{label}</label>
          <input maxLength={limit} {...attributes(name)} />
          {errorText(name)}
        </div>
      ))}
      <div className="field"><label htmlFor="event-category">Category</label>
        <select {...attributes('category')}>
          {Object.entries(eventCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {errorText('category')}
      </div>
      <div className="field"><label htmlFor="event-capacity">Capacity</label>
        <input type="number" min={1} max={100_000} {...attributes('capacity')} />
        {errorText('capacity')}
      </div>
      <div className="field event-span"><label htmlFor="event-description">Description</label>
        <textarea rows={5} maxLength={4000} {...attributes('description')} />
        {errorText('description')}
      </div>
      <p className="form-hint event-span">Enter dates and times in the event time zone, using a name such as Asia/Kolkata.</p>
      {dateFields.map(({ name, label }) => (
        <div className="field" key={name}><label htmlFor={`event-${name}`}>{label}</label>
          <input type="datetime-local" {...attributes(name)} />
          {errorText(name)}
        </div>
      ))}
    </fieldset>
  )
}
