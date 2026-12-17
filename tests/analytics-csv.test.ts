import { describe, expect, it } from 'vitest'
import { analyticsCsvFilename, buildAnalyticsCsv } from '../src/features/analytics/analytics-csv'
import type { AnalyticsReport } from '../src/features/analytics/analytics-data'

const sampleReport: AnalyticsReport = {
  as_of: '2026-12-17T14:00:00+00:00',
  totals: {
    events: 2,
    registrations: 12,
    confirmed: 8,
    waiting: 2,
    active_offers: 1,
    available: 3,
    checked_in: 5,
    joined: 4,
    offered: 3,
    recovered: 2,
    recovered_check_ins: 1,
    settled_events: 1,
    settled_capacity: 10,
    settled_check_ins: 5,
    history_events: 1,
    history_confirmed: 8,
    history_check_ins: 5,
    upcoming_events: 1,
    upcoming_capacity: 10,
    upcoming_confirmed: 4,
    upcoming_check_ins: 0,
  },
  upcoming: [
    {
      id: '00000000-0000-4000-8000-000000000001',
      title: '=SUM(A1:A2), "Quoted" Meetup',
      starts_at: '2026-12-20T10:00:00+00:00',
      timezone: 'Asia/Kolkata',
      capacity: 10,
      confirmed: 4,
      checked_in: 0,
    },
  ],
  recent: [
    {
      id: '00000000-0000-4000-8000-000000000002',
      title: 'Past Workshop',
      starts_at: '2026-12-10T10:00:00+00:00',
      timezone: 'UTC',
      capacity: 10,
      confirmed: 8,
      checked_in: 5,
    },
  ],
}

describe('analytics CSV export', () => {
  it('exports aggregate metrics and events with RFC 4180 quoting and formula neutralization', () => {
    const csv = buildAnalyticsCsv('BLR, Org', sampleReport)
    expect(csv).toContain('"BLR, Org"')
    expect(csv).toContain('"\'=SUM(A1:A2), ""Quoted"" Meetup"')
    expect(csv).toContain('Recorded occupancy (settled 24h+),50.0%')
    expect(csv).toContain('Waitlist conversion,50.0%')
    expect(csv).toContain('Past Workshop,2026-12-10T10:00:00+00:00,UTC,10,8,5')
  })

  it('builds a safe lowercase filename from organization name and report date', () => {
    expect(analyticsCsvFilename('BLR Devs & Friends!', sampleReport.as_of)).toBe('seatrelay-analytics-blr-devs-friends-2026-12-17.csv')
    expect(analyticsCsvFilename('***', 'bad')).toBe('seatrelay-analytics-organization-report.csv')
  })
})

it('neutralizes padded spreadsheet operators', () => {
  expect(buildAnalyticsCsv('  =1+1',sampleReport)).toContain("'  =1+1")
})
