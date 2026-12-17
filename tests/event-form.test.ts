import { describe, expect, it } from 'vitest'
import { eventFormDefaults, eventFormSchema } from '../src/features/events/event-form'

const fields = {
  ...eventFormDefaults(),
  title: 'Community meetup',
  venue: 'Room 2',
  description: 'An event schedule for testing.',
  registration_closes_at: '2027-02-19T13:00',
  confirmation_deadline: '2027-02-19T16:00',
  starts_at: '2027-02-19T18:00',
}

describe('event schedule', () => {
  it('converts local Bengaluru times into UTC instants', () => {
    const result = eventFormSchema.parse(fields)
    expect(result.starts_at).toBe('2027-02-19T12:30:00Z')
    expect(result.registration_closes_at).toBe('2027-02-19T07:30:00Z')
  })

  it('rejects missing deadlines and deadlines after the event start', () => {
    expect(eventFormSchema.safeParse({ ...fields, registration_closes_at: '' }).success).toBe(false)
    expect(eventFormSchema.safeParse({ ...fields, confirmation_deadline: '2027-02-19T19:00' }).success).toBe(false)
  })

  it.each(['2027-03-14T02:30', '2027-11-07T01:30'])('rejects nonexistent or ambiguous local time %s', (starts_at) => {
    expect(eventFormSchema.safeParse({
      ...fields,
      timezone: 'America/New_York',
      starts_at,
    }).success).toBe(false)
  })

  it('defaults offer window to 15 minutes and enforces 1..1440 bounds', () => {
    expect(eventFormSchema.parse(fields).offer_window_minutes).toBe(15)
    expect(eventFormSchema.parse({ ...fields, offer_window_minutes: 30 }).offer_window_minutes).toBe(30)
    expect(eventFormSchema.safeParse({ ...fields, offer_window_minutes: 0 }).success).toBe(false)
    expect(eventFormSchema.safeParse({ ...fields, offer_window_minutes: 1441 }).success).toBe(false)
  })
})
