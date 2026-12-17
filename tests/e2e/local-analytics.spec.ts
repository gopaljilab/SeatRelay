import { expect, test } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'
import { expectAccessible } from './axe'

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')

test('shows a private live analytics report and updates the explainable attendance estimate', async ({ page, baseURL }) => {
  test.setTimeout(95_000)
  const origin = assertLoopback(baseURL).origin
  const fixtures = createFixtures()
  const organizer = fixtures.account('analytics-browser-owner')
  const attendee = fixtures.account('analytics-browser-attendee')
  const secondAttendee = fixtures.account('analytics-browser-second')
  const organization = fixtures.organization(organizer, 'analytics-browser-events')
  const emptyOrganization = fixtures.organization(organizer, 'analytics-browser-empty')

  try {
    const { client } = await fixtures.verifiedAccount(organizer)
    const guest = await fixtures.verifiedAccount(attendee)
    const secondGuest = await fixtures.verifiedAccount(secondAttendee)
    expect((await client.from('profiles').insert({ display_name: organizer.name })).error).toBeNull()
    const org = await client.from('organizations').insert(organization).select('id').single()
    const empty = await client.from('organizations').insert(emptyOrganization).select('id').single()
    expect(org.error).toBeNull()
    expect(empty.error).toBeNull()
    const later = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
    const event = await client.from('events').insert({
      organization_id: org.data.id, title: 'Local analytics workshop', description: 'Disposable browser fixture.',
      category: 'workshop', venue: 'Test hall', city: 'Bengaluru', timezone: 'Asia/Kolkata',
      capacity: 4, registration_closes_at: later(25), confirmation_deadline: later(50), starts_at: later(75),
    }).select('id').single()
    expect(event.error).toBeNull()
    expect((await client.from('events').update({ status: 'published' }).eq('id', event.data.id)).error).toBeNull()
    for (const participant of [guest.client, secondGuest.client]) {
      const registration = await participant.rpc('seat_action', { p_event_id: event.data.id, p_action: 'register' })
      expect(registration.data).toBe('confirmed')
    }

    const destination = `${origin}/organizer/analytics?organization=${org.data.id}`
    await page.goto(destination)
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    await page.getByLabel('Email address').fill(organizer.email)
    await page.getByLabel('Password', { exact: true }).fill(organizer.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(destination)
    const forecast = page.getByRole('region', { name: 'Attendance forecast' })
    await expect(forecast.getByText('1 estimated check-in', { exact: true })).toBeVisible()
    await expect(forecast.getByText(/Assumption-based estimate/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Local analytics workshop' })).toBeVisible()
    await expect(page.getByText('No waitlist entries in this period.')).toBeVisible()
    await expectAccessible(page)

    const assumption = forecast.getByRole('slider', { name: /Assumed attendance rate/ })
    await assumption.press('End')
    await expect(forecast.getByText('2 estimated check-ins', { exact: true })).toBeVisible()
    await assumption.press('Home')
    await expect(forecast.getByText('0 estimated check-ins', { exact: true })).toBeVisible()
    await forecast.getByText('How the forecast is calculated').click()
    await expect(forecast.getByText(/Recorded check-ins plus the remaining/)).toBeVisible()

    const guestTickets = await guest.client.rpc('my_tickets')
    const code = await guest.client.rpc('my_ticket_code', { p_ticket_id: guestTickets.data[0].ticket_id })
    const scan = await client.rpc('record_check_in', { p_event_id: event.data.id, p_code: code.data })
    expect(scan.data.outcome).toBe('checked_in')
    await page.getByRole('button', { name: 'Refresh', exact: true }).click()
    await expect(forecast.getByText('1 estimated check-in', { exact: true })).toBeVisible()

    await page.getByLabel('Organization', { exact: true }).selectOption(empty.data.id)
    await expect(page.getByRole('heading', { name: 'No published events in this period' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Local analytics workshop' })).toHaveCount(0)
    const workspaceMenu = page.getByRole('button', { name: 'Workspace menu' })
    if (await workspaceMenu.isVisible()) await workspaceMenu.click()
    await page.getByRole('link', { name: 'Overview', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Event analytics', exact: true })).toBeVisible()
    await expect(page.getByLabel('Preview data')).toHaveCount(0)
  } finally {
    await page.close().catch(() => undefined)
    fixtures.cleanup()
  }
})
