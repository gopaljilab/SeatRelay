import { useQuery } from '@tanstack/react-query'
import { z } from '../../lib/validation'
import { requireBackend } from '../../lib/amplify'
import type { Database } from '../../lib/database.types'

type TicketRow = Database['public']['Functions']['my_tickets']['Returns'][number]
export type AttendeeTicket = Omit<TicketRow, 'checked_in_at'> & { checked_in_at: string | null }
export const ticketCodePattern = /^SR5-[0-9a-f]{64}$/
export const myTicketsKey = (userId: string) => ['private', userId, 'tickets'] as const

export function useMyTickets(userId: string) {
  return useQuery({
    queryKey: myTicketsKey(userId),
    queryFn: async (): Promise<AttendeeTicket[]> => {
      const { data, error } = await requireBackend().rpc('my_tickets')
      if (error) throw error
      return data
    },
    refetchInterval: 5_000,
    refetchOnWindowFocus: 'always',
  })
}

export async function readTicketCode(ticketId: string) {
  const { data, error } = await requireBackend().rpc('my_ticket_code', { p_ticket_id: ticketId })
  if (error) throw error
  if (!data || !ticketCodePattern.test(data)) throw new Error('Ticket is unavailable.')
  return data
}

export async function listCheckInEvents(organizationId: string) {
  const { data, error } = await requireBackend().from('events')
    .select('id,title,starts_at,timezone')
    .eq('organization_id', organizationId).eq('status', 'published')
    .order('starts_at', { ascending: false }).order('id')
  if (error) throw error
  return data
}

const receiptSchema = z.discriminatedUnion('outcome', [
  z.object({
    outcome: z.enum(['checked_in', 'already_checked_in']),
    checked_in_at: z.iso.datetime({ offset: true }),
    attendee_name: z.string(),
  }),
  z.object({ outcome: z.enum(['forbidden', 'invalid_ticket', 'revoked_ticket', 'event_unavailable']) }),
])

export type CheckInReceipt = z.infer<typeof receiptSchema>

export async function recordCheckIn(eventId: string, code: string) {
  const { data, error } = await requireBackend().rpc('record_check_in', { p_event_id: eventId, p_code: code })
  if (error) throw error
  return receiptSchema.parse(data)
}

export async function readCheckInCount(eventId: string) {
  const { data,count, error } = await requireBackend().from('check_ins').select('id,checked_in_at', { count: 'exact' }).order('checked_in_at',{ascending:false}).limit(10)
    .eq('event_id', eventId)
  if (error) throw error
  return {total:count ?? 0,recent:data}
}
