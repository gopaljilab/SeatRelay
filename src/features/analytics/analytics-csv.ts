import type { AnalyticsReport } from './analytics-data'
import { ratio } from './attendance-model'

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = /^(?:[\t\r\n]|[\s\p{Cc}]*[=+\-@＝＋－＠])/u.test(raw) ? `'${raw}` : raw
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

function row(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(',')
}

function formatRatio(numerator: number, denominator: number): string {
  const value = ratio(numerator, denominator)
  return value === null ? '' : `${(value * 100).toFixed(1)}%`
}

export function buildAnalyticsCsv(organizationName: string, report: AnalyticsReport): string {
  const { as_of, totals, recent, upcoming } = report
  const lines: string[] = [
    row(['Section', 'Metric / Event', 'Value / Starts At', 'Timezone', 'Capacity', 'Confirmed', 'Recorded Check-ins', 'Notes']),
    row(['Summary', 'Organization', organizationName, '', '', '', '', `As of ${as_of}`]),
    row(['Summary', 'Published events (90d cohort)', totals.events]),
    row(['Summary', 'Registrations', totals.registrations]),
    row(['Summary', 'Confirmed attendees', totals.confirmed]),
    row(['Summary', 'Currently waitlisted', totals.waiting]),
    row(['Summary', 'Active offers', totals.active_offers]),
    row(['Summary', 'Available seats', totals.available, '', '', '', '', 'Excludes paused or closed events']),
    row(['Summary', 'Recorded check-ins', totals.checked_in]),
    row(['Summary', 'Waitlist joins', totals.joined]),
    row(['Summary', 'Waitlist offers issued', totals.offered]),
    row(['Summary', 'Recovered seats (accepted offers)', totals.recovered]),
    row(['Summary', 'Recovered seats checked in', totals.recovered_check_ins]),
    row(['Summary', 'Recorded occupancy (settled 24h+)', formatRatio(totals.settled_check_ins, totals.settled_capacity), '', totals.settled_capacity, '', totals.settled_check_ins, `${totals.settled_events} settled event(s)`]),
    row(['Summary', 'Waitlist conversion', formatRatio(totals.recovered, totals.joined)]),
  ]

  for (const event of upcoming) {
    lines.push(row(['Upcoming event', event.title, event.starts_at, event.timezone, event.capacity, event.confirmed, event.checked_in, '']))
  }
  for (const event of recent) {
    lines.push(row(['Recent event', event.title, event.starts_at, event.timezone, event.capacity, event.confirmed, event.checked_in, '']))
  }

  return lines.join('\r\n') + '\r\n'
}

export function analyticsCsvFilename(organizationName: string, asOf: string): string {
  const slug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'organization'
  const day = asOf.slice(0, 10).replace(/[^0-9-]/g, '') || 'report'
  return `seatrelay-analytics-${slug}-${day}.csv`
}
