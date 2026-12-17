import { z } from '../../lib/validation'
import { requireBackend } from '../../lib/amplify'

const count = z.number().int().nonnegative()
const timestamp = z.iso.datetime({ offset: true })
const event = z.object({
  id: z.uuid(), title: z.string(), starts_at: timestamp, timezone: z.string(),
  capacity: count, confirmed: count, checked_in: count,
})
const reportSchema = z.object({
  as_of: timestamp,
  totals: z.object({
    events: count, registrations: count, confirmed: count, waiting: count, active_offers: count,
    available: count, checked_in: count, joined: count, offered: count, recovered: count, recovered_check_ins: count,
    settled_events: count, settled_capacity: count, settled_check_ins: count,
    history_events: count, history_confirmed: count, history_check_ins: count,
    upcoming_events: count, upcoming_capacity: count, upcoming_confirmed: count, upcoming_check_ins: count,
  }),
  upcoming: z.array(event),
  recent: z.array(event),
})

export type AnalyticsReport = z.infer<typeof reportSchema>

export async function readOrganizerAnalytics(organizationId: string) {
  const { data, error } = await requireBackend().rpc('organizer_analytics', { p_organization_id: organizationId })
  if (error) throw error
  return reportSchema.parse(data)
}
