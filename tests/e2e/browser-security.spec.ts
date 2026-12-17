import { mkdir, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('local server keeps test artifacts private and sends defensive browser headers', async ({ request }) => {
  const response = await request.get('/')
  expect(response.ok()).toBe(true)
  expect(response.headers()).toMatchObject({
    'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(self), microphone=(), geolocation=()',
  })

  const file = `phase7-private-${randomUUID()}.txt`
  const directories = ['output/playwright', '.playwright-cli', 'test-results', 'playwright-report']
  for (const directory of directories) {
    const fixture = `${directory}/${file}`
    const sentinel = 'Disposable access-control check'
    await mkdir(directory, { recursive: true })
    try {
      await writeFile(fixture, sentinel, { flag: 'wx' })
      const artifact = await request.get(`/${fixture}`)
      expect(await artifact.text()).not.toContain(sentinel)
    } finally {
      await rm(fixture, { force: true })
    }
  }
})

test('production resource policy allows built assets and defers seat animation until interaction', async ({ page }) => {
  test.skip(Boolean(process.env.SEATRELAY_TEST_URL) && !process.env.SEATRELAY_PRODUCTION_PREVIEW, 'Checks a production build.')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    const violations: Array<{ directive: string; blocked: string; source: string }> = []
    Object.defineProperty(window, 'testSeatRelayPolicyViolations', { value: violations })
    document.addEventListener('securitypolicyviolation', (event) => violations.push({
      directive: event.effectiveDirective, blocked: event.blockedURI, source: event.sourceFile,
    }))
  })
  const animationModule = /\/assets\/AnimatedSeat-[^/]+\.js$/
  const requested: string[] = []
  page.on('request', (request) => {
    if (animationModule.test(new URL(request.url()).pathname)) requested.push(request.url())
  })
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /script-src 'self'/)
  await expect(page.getByRole('button', { name: 'Calculate impact' })).toBeVisible()
  expect(requested).toHaveLength(0)
  const animated = page.waitForResponse((asset) => animationModule.test(new URL(asset.url()).pathname) && asset.ok())
  await page.getByRole('button', { name: 'Simulate cancellation (D6)' }).click()
  await animated
  await expect(page.getByRole('button', { name: 'Send seat offer' })).toBeVisible()
  expect(await page.evaluate(() => (window as Window & { testSeatRelayPolicyViolations: string[] }).testSeatRelayPolicyViolations)).toEqual([])
})
