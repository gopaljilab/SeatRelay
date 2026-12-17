import { expect, test } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'

test('a missing route module shows recovery and reloads the requested page', async ({ page }) => {
  const routeModule = /\/(?:src\/features\/events\/PublicEvents\.tsx|assets\/PublicEvents-[^/]+\.js)(?:\?.*)?$/
  await page.route(routeModule, (route) => route.abort('failed'))
  await page.goto('/events')
  await expect(page.getByRole('alert')).toContainText('Couldn’t open this page')
  await page.unroute(routeModule)
  await page.getByRole('button', { name: 'Reload page' }).click()
  await expect(page.getByRole('heading', { name: 'Discover events', exact: true })).toBeVisible()
})

test('users can change theme while browser storage is unavailable', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem'] as const) {
      const original = Storage.prototype[method]
      Object.defineProperty(Storage.prototype, method, {
        value(this: Storage, key: string, ...args: string[]) {
          if (key === 'seatrelay-theme') throw new DOMException('Storage unavailable', 'SecurityError')
          return Reflect.apply(original, this, [key, ...args])
        },
      })
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.goto('/organizer/preview')
  await expect(page.getByRole('heading', { name: 'Organizer overview' })).toBeVisible()
})

test('live discovery recovers after an unavailable Data API request', async ({ page, baseURL }) => {
  test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the local Amplify Data API.')
  assertLoopback(baseURL)
  const { api } = createFixtures()
  const isEventsRead = (url: URL) => url.origin === api.origin && url.pathname === '/rest/events'
  await page.route(isEventsRead, (route) => route.abort('failed'))
  await page.goto('/events')
  await expect(page.getByRole('alert')).toContainText('Couldn’t load events', { timeout: 20_000 })
  await page.unroute(isEventsRead)
  const recovered = page.waitForResponse((response) => isEventsRead(new URL(response.url())) && response.ok())
  await page.getByRole('button', { name: 'Try again' }).click()
  await recovered
  await expect(page.getByRole('alert')).toHaveCount(0)
})
