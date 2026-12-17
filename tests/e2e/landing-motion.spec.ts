import { expect, test, type Locator } from '@playwright/test'

const topInset = (fill: Locator) => fill.evaluate((element) => {
  const clip = getComputedStyle(element).clipPath
  return clip === 'none' ? 0 : Number.parseFloat(clip.replace('inset(', ''))
})

test('organizer preview follows scrolling and keeps the sample totals accessible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const preview = page.locator('.dashboard-preview')
  const scrollPreviewTo = (fraction: number) => preview.evaluate((element, fraction) => {
    window.scrollTo(0, window.scrollY + element.getBoundingClientRect().top - window.innerHeight * fraction)
  }, fraction)
  const checkedIn = preview.getByRole('progressbar', { name: 'Checked in' })
  const fill = checkedIn.locator('[data-scroll-fill]')

  await scrollPreviewTo(0.68)
  await expect.poll(() => topInset(fill)).toBeGreaterThan(5)
  await expect.poll(() => topInset(fill)).toBeLessThan(85)
  await expect(fill).toHaveCSS('transform', 'none')
  await expect(checkedIn).toHaveAttribute('aria-valuetext', '27 of 32 seats')

  await scrollPreviewTo(0.35)
  await expect.poll(() => topInset(fill)).toBe(0)
  await scrollPreviewTo(0.68)
  await expect.poll(() => topInset(fill)).toBeGreaterThan(5)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(fill).toHaveCSS('clip-path', 'none')
  await expect(fill).not.toHaveAttribute('style', /clip-path/)
  await expect(page.locator('[data-scroll-count]')).toHaveText(['200', '80', '50'])
})

test('reduced motion displays the complete landing page without loading scroll effects', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const motionRequests: string[] = []
  page.on('request', (request) => {
    if (/\/landing-motion[.-][^/]+/.test(new URL(request.url()).pathname)) motionRequests.push(request.url())
  })
  await page.goto('/#organizers')
  await expect(page.getByRole('heading', { name: 'See the room as it fills.' })).toBeVisible()
  await expect(page.locator('[data-scroll-count]')).toHaveText(['200', '80', '50'])
  await expect(page.locator('[data-scroll-fill]').first()).toHaveCSS('clip-path', 'none')
  expect(motionRequests).toEqual([])
})

test('landing sections and controls fit each supported width', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (const width of [280, 320, 360, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 780 })
    await expect(page.getByRole('button', { name: 'Calculate impact' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test('the startup loader displays before React and clears after the first render', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let releaseEntry!: () => void
  const entryReady = new Promise<void>((resolve) => { releaseEntry = resolve })
  await page.route(/\/(src\/main\.tsx|assets\/index-[^/]+\.js)(\?.*)?$/, async (route) => {
    await entryReady
    await route.continue()
  })

  try {
    await page.goto('/', { waitUntil: 'commit' })
    const loader = page.locator('.startup-loader')
    await expect(loader.getByRole('status')).toContainText('Loading SeatRelay')
    await expect(loader).toHaveCSS('background-color', 'rgb(21, 24, 43)')
    await expect(loader.locator('.startup-mark span').first()).toHaveCSS('animation-name', 'none')
  } finally {
    releaseEntry()
  }

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.startup-loader')).toHaveCount(0)
})
