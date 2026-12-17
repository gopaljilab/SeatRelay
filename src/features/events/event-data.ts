import { requireBackend } from '../../lib/amplify'
import type { Database } from '../../lib/database.types'
import type { EventValues } from './event-form'

export type ManagedEvent = Database['public']['Tables']['events']['Row']

export const publicEventKeys = ['public-events'] as const
export const eventPageSize = 12
const publicFields = 'id,cover_jpeg,title,description,category,venue,city,capacity,timezone,starts_at,registration_closes_at,confirmation_deadline,registration_paused,offer_window_minutes'

export async function findPublicEvents(filters: { title: string; city: string; category: string; page: number }) {
  const from = (filters.page - 1) * eventPageSize
  const query = requireBackend().from('events').select(publicFields).eq('status', 'published').eq('visibility','public')
    .gte('starts_at', new Date().toISOString()).order('starts_at').order('id').range(from, from + eventPageSize)
  const contains = (value: string) => `%${value.replace(/[\\%_*]/g, '\\$&')}%`
  if (filters.title) query.ilike('title', contains(filters.title))
  if (filters.city) query.ilike('city', contains(filters.city))
  if (filters.category) query.eq('category', filters.category)

  const { data, error } = await query
  if (error) throw error
  return { events: data.slice(0, eventPageSize), hasMore: data.length > eventPageSize }
}

export async function readPublishedEvent(id: string) {
  const { data, error } = await requireBackend().rpc('published_event',{p_id:id}).maybeSingle()
  if (error) throw error
  if(!data) return null
  const cover=await requireBackend().rpc('published_cover',{p_id:id})
  return {...data,cover_jpeg:cover.data ?? ''}
}

export async function listManagedEvents(organizationId: string, page: number) {
  const from = (page - 1) * eventPageSize
  const { data, error } = await requireBackend().from('events').select()
    .eq('organization_id', organizationId).order('starts_at', { ascending: false }).order('id')
    .range(from, from + eventPageSize)
  if (error) throw error
  return { events: data.slice(0, eventPageSize), hasMore: data.length > eventPageSize }
}

export async function readManagedEvent(id: string, organizationIds: string[]) {
  const { data, error } = await requireBackend().from('events').select()
    .eq('id', id).in('organization_id', organizationIds).maybeSingle()
  if (error) throw error
  return data
}

export async function createEvent(organizationId: string, values: EventValues) {
  const { data, error } = await requireBackend().from('events')
    .insert({ ...values, organization_id: organizationId }).select().single()
  if (error) throw error
  return data
}

export class EventConflict extends Error {}

export async function updateEvent(
  event: ManagedEvent,
  values: EventValues | { status: 'published' | 'canceled' } | { registration_paused: boolean },
) {
  const { data, error } = await requireBackend().from('events').update(values)
    .eq('id', event.id).eq('revision', event.revision).select().maybeSingle()
  if (error) throw error
  if (!data) throw new EventConflict('This event changed or your access was removed. Reload it before continuing.')
  return data
}
