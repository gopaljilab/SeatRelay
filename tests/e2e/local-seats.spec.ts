import { expect, test, type Page } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')

async function signInForEvent(page: Page, eventUrl: string, account: { email: string; password: string }) {
  await page.goto(eventUrl, { waitUntil: 'domcontentloaded' })
  await page.getByRole('link', { name: 'Sign in to register' }).click()
  await page.getByLabel('Email address').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(eventUrl)
}

test('waitlists an attendee, delivers a seat offer, and confirms acceptance', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000)
  const origin = assertLoopback(baseURL).origin
  const fixtures = createFixtures()
  const organizer = fixtures.account('seat-browser-owner')
  const first = fixtures.account('seat-browser-first')
  const next = fixtures.account('seat-browser-next')
  const organization = fixtures.organization(organizer, 'seat-browser-team')
  const nextAttendee = await browser.newPage()
  const eventTitle = `${organization.slug} event`
  const later = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

  try {
    const { client } = await fixtures.verifiedAccount(organizer)
    await fixtures.verifiedAccount(first)
    await fixtures.verifiedAccount(next)
    expect((await client.from('profiles').insert({ display_name: organizer.name })).error).toBeNull()
    const org = await client.from('organizations').insert(organization).select('id').single()
    expect(org.error).toBeNull()
    const draft = await client.from('events').insert({
      organization_id: org.data.id, title: eventTitle,
      description: 'An event for the local seat recovery flow.',
      category: 'meetup', venue: 'Test hall', city: 'Bengaluru',
      capacity: 1, timezone: 'Asia/Kolkata', registration_closes_at: later(30),
      confirmation_deadline: later(60), starts_at: later(90),
    }).select('id').single()
    expect(draft.error).toBeNull()
    expect((await client.from('events').update({ status: 'published' }).eq('id', draft.data.id)).error).toBeNull()
    const eventUrl = `${origin}/events/${draft.data.id}`

    await signInForEvent(page, eventUrl, first)
    await page.getByRole('button', { name: 'Register for this event' }).click()
    await expect(page.getByText('Your seat is confirmed.', { exact: true })).toBeVisible()

    await signInForEvent(nextAttendee, eventUrl, next)
    await nextAttendee.getByRole('button', { name: 'Register for this event' }).click()
    await expect(nextAttendee.getByText('You’re number 1 on the waitlist.')).toBeVisible()

    await page.getByRole('button', { name: 'Cancel registration', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm cancellation', exact: true }).click()
    await expect(page.getByText('Your registration has been canceled.', { exact: true })).toBeVisible()

    await nextAttendee.goto(`${origin}/attendee/notifications`, { waitUntil: 'domcontentloaded' })
    await expect(nextAttendee.getByRole('heading', { name: `Seat offer for ${eventTitle}` })).toBeVisible()
    await expect(nextAttendee.getByText('Joined waitlist for '+eventTitle)).toBeVisible()
    await expect(nextAttendee.getByText('Mark as read')).toHaveCount(2)
    await nextAttendee.getByText('Mark as read').first().click()
    await expect(nextAttendee.getByText('Mark as read')).toHaveCount(1)
    await nextAttendee.getByText('Mark as read').click()
    await expect(nextAttendee.getByText(/0 unread in/)).toBeVisible()
    await nextAttendee.reload()
    await expect(nextAttendee.getByText(/0 unread in/)).toBeVisible()
    await nextAttendee.getByRole('link', { name: 'View current offers' }).click()
    await expect(nextAttendee.getByText('A seat is available for you.')).toBeVisible()
    await expect(nextAttendee.getByText(/Accept by/)).toBeVisible()
    await nextAttendee.getByRole('button', { name: 'Accept seat' }).click()
    await expect(nextAttendee.getByRole('heading', { name: 'No active seat offers' })).toBeVisible()
    await nextAttendee.goto(`${origin}/attendee/events`, { waitUntil: 'domcontentloaded' })
    await expect(nextAttendee.getByText('Your seat is confirmed.', { exact: true })).toBeVisible()
  } finally {
    await Promise.allSettled([nextAttendee.close(), page.close()])
    fixtures.cleanup()
  }
})
