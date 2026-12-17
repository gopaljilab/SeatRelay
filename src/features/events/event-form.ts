import { Temporal } from '@js-temporal/polyfill'
import { z } from '../../lib/validation'
import { isEventCategory, type EventCategory } from './event-display'
import type { ManagedEvent } from './event-data'

const scheduleFields = ['registration_closes_at', 'confirmation_deadline', 'starts_at'] as const

const draftFields = z.object({
  cover_jpeg: z.string().max(60000).default(''),
  visibility: z.enum(['public','unlisted']).default('public'),
  title: z.string().trim().min(1, 'Enter an event title.').max(120),
  description: z.string().trim().min(1, 'Describe the event.').max(4000),
  category: z.custom<EventCategory>((value) => typeof value === 'string' && isEventCategory(value), 'Choose an event category.'),
  venue: z.string().trim().min(1, 'Enter a venue.').max(140),
  city: z.string().trim().min(1, 'Enter a city.').max(100),
  capacity: z.number({ error: 'Enter a capacity.' }).int().min(1).max(100_000),
  offer_window_minutes: z.number({ error: 'Enter an offer window in minutes.' }).int().min(1).max(1440),
  timezone: z.string().trim().min(1).max(100),
  starts_at: z.string(),
  registration_closes_at: z.string(),
  confirmation_deadline: z.string(),
})

export const eventFormSchema = draftFields.transform((values, context) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: values.timezone })
    if (/^[+-]/.test(values.timezone)) throw new RangeError('Use a named time zone')
  } catch {
    context.addIssue({ code: 'custom', path: ['timezone'], message: 'Enter a named time zone such as Asia/Kolkata.' })
    return z.NEVER
  }

  const schedule = scheduleFields.map((field) => {
    try {
      return Temporal.PlainDateTime.from(values[field])
        .toZonedDateTime(values.timezone, { disambiguation: 'reject' }).toInstant()
    } catch {
      context.addIssue({ code: 'custom', path: [field], message: 'Enter a valid date and time in the event time zone.' })
      return null
    }
  })

  const [registration, confirmation, start] = schedule
  if (!registration || !confirmation || !start) return z.NEVER
  if (Temporal.Instant.compare(registration, confirmation) > 0) {
    context.addIssue({ code: 'custom', path: ['registration_closes_at'], message: 'Registration must close by the confirmation deadline.' })
  }
  if (Temporal.Instant.compare(confirmation, start) >= 0) {
    context.addIssue({ code: 'custom', path: ['confirmation_deadline'], message: 'The confirmation deadline must be before the event starts.' })
  }

  return {
    ...values,
    registration_closes_at: registration.toString(),
    confirmation_deadline: confirmation.toString(),
    starts_at: start.toString(),
  }
})

export type EventFormFields = z.input<typeof eventFormSchema>
export type EventValues = z.output<typeof eventFormSchema>

export function eventFormDefaults(event?: ManagedEvent): EventFormFields {
  const timezone = event?.timezone ?? 'Asia/Kolkata'
  function localTime(instant?: string) {
    return instant ? Temporal.Instant.from(instant).toZonedDateTimeISO(timezone)
      .toPlainDateTime().toString({ smallestUnit: 'minute' }) : ''
  }

  return {
    cover_jpeg: event?.cover_jpeg ?? '',
    visibility: event?.visibility==='unlisted'?'unlisted':'public',
    title: event?.title ?? '',
    description: event?.description ?? '',
    category: event && isEventCategory(event.category) ? event.category : 'meetup',
    venue: event?.venue ?? '',
    city: event?.city ?? 'Bengaluru',
    capacity: event?.capacity ?? 50,
    offer_window_minutes: event?.offer_window_minutes ?? 15,
    timezone,
    starts_at: localTime(event?.starts_at),
    registration_closes_at: localTime(event?.registration_closes_at),
    confirmation_deadline: localTime(event?.confirmation_deadline),
  }
}
