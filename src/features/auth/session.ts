import { useSyncExternalStore } from 'react'
import { backend } from '../../lib/amplify'
import { eventIdPattern } from '../events/event-display'

const initialSession = { data: null, error: null, isPending: false }
const authStore = backend?.auth.$store

function readSession() {
  return authStore?.get() ?? initialSession
}

function subscribe(listener: () => void) {
  return authStore?.subscribe(listener) ?? (() => {})
}

export function useAuthSession() {
  return useSyncExternalStore(subscribe, readSession)
}

export type AccountUser = NonNullable<ReturnType<typeof readSession>['data']>['user']

export function accountDestination(value: string | null) {
  if (value === '/organizer' || value === '/organizer/settings' || value === '/organizer/check-in' || value === '/attendee' || value === '/attendee/settings' || value === '/attendee/tickets' ||
      value === '/attendee/events' || value === '/attendee/waitlist' ||
      value === '/attendee/offers' || value === '/attendee/notifications') {
    return value
  }
  const eventsRoute = value?.match(/^\/organizer\/events(?:\/new)?(?:\?organization=([0-9a-f-]+))?$/i)
  if (eventsRoute && (!eventsRoute[1] || eventIdPattern.test(eventsRoute[1]))) return eventsRoute[0]
  const analyticsRoute = value?.match(/^\/organizer\/analytics(?:\?organization=([0-9a-f-]+))?$/i)
  if (analyticsRoute && (!analyticsRoute[1] || eventIdPattern.test(analyticsRoute[1]))) return analyticsRoute[0]
  const checkInRoute = value?.match(/^\/organizer\/check-in\?organization=([0-9a-f-]+)&event=([0-9a-f-]+)$/i)
  if (checkInRoute && eventIdPattern.test(checkInRoute[1]) && eventIdPattern.test(checkInRoute[2])) return checkInRoute[0]
  const publicId = value?.match(/^\/events\/([^/]+)$/)?.[1]
  if (publicId && eventIdPattern.test(publicId)) return `/events/${publicId}`
  const attendeeEventRoute = value?.match(/^\/attendee\/(?:tickets|offers)\?event=([^&]+)$/)
  if (attendeeEventRoute && eventIdPattern.test(attendeeEventRoute[1])) return attendeeEventRoute[0]
  const eventRoute = value?.match(/^\/organizer\/events\/([^/]+)\/(edit|activity)$/)
  return eventRoute && eventIdPattern.test(eventRoute[1]) ? eventRoute[0] : '/account'
}
