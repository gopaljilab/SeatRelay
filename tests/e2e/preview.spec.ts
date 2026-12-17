import { expect, test } from '@playwright/test'

test('releases, holds, reassigns and resets a numbered seat', async ({ page }) => {
  await page.goto('/')
  const demo = page.getByRole('region', { name: 'Seat recovery simulator' })
  await expect(demo.locator('.seat')).toHaveText(
    [...'ABCD'].flatMap((row) => Array.from({ length: 8 }, (_, index) => `${row}${index + 1}`)),
  )
  await expect(demo.locator('.seat.is-available, .seat.is-offered')).toHaveCount(0)
  await demo.getByRole('button', { name: 'Simulate cancellation (D6)' }).click()
  await expect(demo.getByRole('status')).toHaveText('Seat D6 is free. The first person in line is next.')
  await expect(demo.getByTitle('D6: Available')).toBeVisible()
  await expect(demo.getByText('31 / 32')).toBeVisible()
  await demo.getByRole('button', { name: 'Reset simulation' }).click()
  await expect(demo.getByRole('button', { name: 'Simulate cancellation (D6)' })).toBeFocused()
  await demo.getByRole('button', { name: 'Simulate cancellation (D6)' }).click()
  await demo.getByRole('button', { name: 'Send seat offer' }).click()
  await expect(demo.getByTitle('D6: Held for an offer')).toBeVisible()
  await expect(demo.getByText('32 / 32')).toBeVisible()
  await demo.getByRole('button', { name: 'Accept offer' }).click()
  await expect(demo.getByRole('status')).toHaveText('Offer accepted. Seat D6 went to the first person in line.')
  await expect(demo.getByTitle('D6: Recovered')).toBeVisible()
  await expect(demo.getByText('32 / 32')).toBeVisible()
  await demo.getByRole('button', { name: 'Reset simulation' }).click()
  await expect(demo.getByRole('status')).toHaveText('The room is fully reserved.')
})

test('explains in-app seat recovery and gives organizers and attendees clear routes', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('#product')
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText(/Turn cancellations.*into full seats\./)
  await expect(hero.locator('.hero-description')).toContainText('timed in-app offer')
  await expect(hero.locator('.hero-description')).toContainText('QR check-in')
  await expect(hero.getByRole('link', { name: 'Create an event' })).toHaveAttribute('href', '/organizer/events/new')
  await expect(hero.getByRole('link', { name: 'Discover events' })).toHaveAttribute('href', '/events')
  await expect(page.locator('.final-cta').getByRole('link')).toHaveText(['Create an event', 'Discover events'])
  await expect(page.getByText(/SeatRelay automatically reserves the released seat/)).toBeVisible()
  await page.getByText('Can SeatRelay overbook an event?', { exact: true }).click()
  await expect(page.getByText(/counts active seat offers and confirmed registrations/)).toBeVisible()
  await expect(page.getByText(/SeatRelay automatically reserves the released seat/)).toBeHidden()
})
test('calculates impact and validates capacity', async ({ page }) => {
  await page.goto('/#impact')
  await page.getByLabel('Venue capacity').fill('0')
  await page.getByRole('button', { name: 'Calculate impact' }).click()
  await expect(page.getByLabel('Venue capacity')).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel('Venue capacity').fill('200')
  await page.getByLabel('People on the waitlist').fill('10')
  await page.getByRole('button', { name: 'Calculate impact' }).click()
  await expect(page.getByText('78%', { exact: true })).toBeVisible()
  await page.getByLabel('Offer acceptance (%)').fill('100')
  await page.getByLabel('Attendance after acceptance (%)').fill('100')
  await page.getByRole('button', { name: 'Calculate impact' }).click()
  await expect(page.getByText('80%', { exact: true })).toBeVisible()
  await page.getByText('Formula and assumptions').click()
  await expect(page.getByText(/model estimates 50 no-shows and up to 10 offers/)).toBeVisible()
})

test('loads dashboard deep links and navigates across preview states', async ({ page }) => {
  await page.goto('/organizer')
  await expect(page.getByRole('heading', { name: 'Organizer overview' })).toBeVisible()
  await expect(page.getByText('Actual occupancy', { exact: true })).toBeVisible()
  await page.getByLabel('Preview data').selectOption('empty')
  await expect(page.getByRole('heading', { name: 'No events yet' })).toBeVisible()
  await page.getByLabel('Preview data').selectOption('error')
  await expect(page.getByRole('alert')).toContainText('Couldn’t load this workspace')
  await page.getByLabel('Preview data').selectOption('populated')
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
  await page.getByRole('link', { name: 'attendee preview' }).click()
  const workspaceMenu = page.getByRole('button', { name: 'Workspace menu' })
  if (await workspaceMenu.isVisible()) await workspaceMenu.click()
  await page.getByRole('link', { name: 'Digital tickets' }).click()
  if (process.env.SEATRELAY_TEST_URL) {
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fattendee%2Ftickets/i)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible()
  } else {
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Account services are unavailable' })).toBeVisible()
  }
})

test('uses responsive navigation and persists theme', async ({ page, isMobile }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/')
  const menu = page.getByRole('button', { name: 'Open navigation' })
  if (isMobile) {
    await expect(menu).toBeVisible()
    await menu.click()
  } else {
    await expect(menu).toBeHidden()
  }
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Discover events' }).click()
  await page.getByRole('link', { name: 'Browse sample events' }).click()
  await page.getByRole('link', { name: 'Event details' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Bengaluru Developer Meetup' })).toBeVisible()
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await page.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(
    await page.locator('html').evaluate((root) => root.clientWidth),
  )
})
