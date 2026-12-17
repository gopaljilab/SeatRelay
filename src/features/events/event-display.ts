export const eventCategories = {
  meetup: 'Meetup',
  workshop: 'Workshop',
  hackathon: 'Hackathon',
  conference: 'Conference',
  community: 'Community',
  other: 'Other',
} as const

export type EventCategory = keyof typeof eventCategories

export function isEventCategory(category: string): category is EventCategory {
  return Object.hasOwn(eventCategories, category)
}

export function categoryLabel(category: string) {
  return isEventCategory(category) ? eventCategories[category] : eventCategories.other
}

export function eventDate(instant: string, timezone: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(instant))
}

export function eventStamp(instant: string, timezone: string) {
  const date = new Date(instant)
  const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', timeZone: timezone }).format(date)
  const month = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: timezone }).format(date).toUpperCase()
  return { day, month }
}

export function eventPhotoClass(category: string) {
  if (category === 'hackathon' || category === 'workshop') return 'p1'
  if (category === 'conference' || category === 'other') return 'p2'
  return ''
}

export const eventIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
