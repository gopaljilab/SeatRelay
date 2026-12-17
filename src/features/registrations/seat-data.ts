import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { requireBackend } from '../../lib/amplify'
import type { Database } from '../../lib/database.types'
import { z } from '../../lib/validation'

type SeatRow = Database['public']['Functions']['my_seats']['Returns'][number]
export type AttendeeSeat = Omit<SeatRow, 'queue_position' | 'offer_id' | 'offer_deadline'> & {
  queue_position: number | null
  offer_id: string | null
  offer_deadline: string | null
}

export type SeatAction = 'register' | 'cancel' | 'accept_offer' | 'decline_offer'

export const mySeatKey = (userId: string) => ['private', userId, 'my-seats'] as const
export const notificationsKey = (userId: string) => ['private', userId, 'notifications'] as const
export const eventManagementKey = (userId: string, eventId: string) => ['private', userId, 'event-management', eventId] as const

export async function canManageEvent(eventId: string) {
  const { data, error } = await requireBackend().rpc('can_manage_event', { p_event_id: eventId })
  if (error) throw error
  return data
}

export function useSeatClock(
  liveDeadlines: readonly (string | null | undefined)[],
  boundaryTimes: readonly (string | null | undefined)[] = [],
) {
  const [now, setNow] = useState(Date.now)
  const liveKey = liveDeadlines.filter(Boolean).join('|')
  const boundaryKey = boundaryTimes.filter(Boolean).join('|')
  useEffect(() => {
    const parseFuture = (key: string, from: number) => key
      ? key.split('|').map((value) => Date.parse(value)).filter((time) => Number.isFinite(time) && time > from)
      : []
    let disposed = false
    let interval: number | undefined
    let timeout: number | undefined

    const clear = () => {
      if (interval !== undefined) window.clearInterval(interval)
      if (timeout !== undefined) window.clearTimeout(timeout)
      interval = undefined
      timeout = undefined
    }

    const scheduleBoundary = (from: number) => {
      const nextBoundary = parseFuture(boundaryKey, from).sort((a, b) => a - b)[0]
      if (nextBoundary === undefined) return
      // Cap timeout delay to stay safely within the 32-bit signed timer limit.
      timeout = window.setTimeout(() => {
        if (disposed) return
        const tick = Date.now()
        setNow(tick)
        scheduleBoundary(tick)
      }, Math.min(nextBoundary - from + 250, 2_147_000_000))
    }

    const current = Date.now()
    if (parseFuture(liveKey, current).length > 0) {
      interval = window.setInterval(() => {
        if (disposed) return
        const tick = Date.now()
        setNow(tick)
        if (parseFuture(liveKey, tick).length === 0) {
          clear()
          scheduleBoundary(tick)
        }
      }, 1_000)
    } else {
      scheduleBoundary(current)
    }

    return () => {
      disposed = true
      clear()
    }
  }, [liveKey, boundaryKey])
  return now
}

export function useMySeats(userId: string | undefined, eventId?: string) {
  const query = useQuery({
    queryKey: [...mySeatKey(userId ?? ''), eventId ?? 'all'],
    queryFn: async (): Promise<AttendeeSeat[]> => {
      const { data, error } = await requireBackend().rpc('my_seats', eventId ? { p_event_id: eventId } : {})
      if (error) throw error
      return data
    },
    enabled: Boolean(userId),
    refetchInterval: 5_000,
    refetchOnWindowFocus: 'always',
  })

  useEffect(() => {
    if (!userId) return
    const reconcile = () => {
      if (document.visibilityState === 'visible') void query.refetch()
    }
    document.addEventListener('visibilitychange', reconcile)
    return () => document.removeEventListener('visibilitychange', reconcile)
  }, [userId, query])

  return query
}

export async function seatAction(eventId: string, action: SeatAction, offerId?: string | null) {
  const { data, error } = await requireBackend().rpc('seat_action', {
    p_event_id: eventId,
    p_action: action,
    ...(offerId ? { p_offer_id: offerId } : {}),
  })
  if (action === 'cancel' && error?.code === '23514' && error.message === 'A checked-in registration cannot be canceled.') {
    return 'already_checked_in'
  }
  if (error) throw error
  return data
}

export async function readNotifications(userId: string) {
  const client=requireBackend()
  const updates=await client.from('event_notices').select('id,event_id,kind,created_at,is_read')
    .eq('recipient_id',userId).order('created_at',{ascending:false}).limit(50)
  if(updates.error) throw updates.error
  const { data, error } = await client.from('notifications').select('id,event_id,offer_id,created_at,is_read')
    .eq('recipient_id', userId).order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return [...data.map(row=>({...row,kind:'offer'})),...updates.data.map(row=>({...row,offer_id:null}))]
    .sort((a,b)=> Date.parse(b.created_at)-Date.parse(a.created_at)).slice(0,50)
}

const count = z.number().int().nonnegative()
const allocationSchema = z.object({
  capacity: count.positive(), confirmed: count, waiting: count, offers: count,
  unreserved: count, recovered: count, checkedIn: count,
  activity: z.array(z.object({ id: count, action: z.string(), created_at: z.iso.datetime({ offset: true }) })),
})

export async function readAllocation(eventId: string) {
  const { data, error } = await requireBackend().rpc('event_allocation_snapshot', { p_event_id: eventId })
  if (error) throw error
  return allocationSchema.parse(data)
}
