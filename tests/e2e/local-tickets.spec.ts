import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import QRCode from 'qrcode'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'
import { expectAccessible } from './axe'

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')

async function signIn(page: Page, destination: string, account: { email: string; password: string }) {
  await page.goto(destination)
  await page.getByLabel('Email address').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(destination)
}

async function showInCamera(page: Page, image: string) {
  await page.evaluate(async (source) => {
    const png = new Image()
    png.src = source
    await png.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const draw = canvas.getContext('2d')!
    draw.imageSmoothingEnabled = false
    const renderFrame = () => {
      draw.fillStyle = '#fff'
      draw.fillRect(0, 0, 640, 480)
      draw.drawImage(png, 168, 88, 304, 304)
    }
    renderFrame()
    let media: MediaStream | undefined
    Object.defineProperty(window, 'testTicketCameraStopped', {
      configurable: true,
      get: () => media?.getTracks().every((track) => track.readyState === 'ended') ?? false,
    })
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: async () => {
        media = canvas.captureStream(12)
        const stream = media
        const interval = window.setInterval(() => {
          if (stream.getTracks().every((track) => track.readyState === 'ended')) window.clearInterval(interval)
          else renderFrame()
        }, 80)
        return stream
      },
    })
  }, image)
  await page.getByRole('button', { name: 'Start camera' }).click()
}

test('renders a ticket QR and records one admission across image, camera and code retries', async ({ page, browser, baseURL, isMobile, hasTouch }) => {
  test.setTimeout(95_000)
  const origin = assertLoopback(baseURL).origin
  const fixtures = createFixtures()
  const organizer = fixtures.account('qr-browser-owner')
  const attendee = fixtures.account('qr-browser-guest')
  const organization = fixtures.organization(organizer, 'qr-browser-event')
  const attendeeContext = await browser.newContext({ viewport: page.viewportSize() ?? undefined, isMobile, hasTouch })
  const attendeePage = await attendeeContext.newPage()

  try {
    const { client } = await fixtures.verifiedAccount(organizer)
    const guest = await fixtures.verifiedAccount(attendee)
    expect((await client.from('profiles').insert({ display_name: organizer.name })).error).toBeNull()
    const org = await client.from('organizations').insert(organization).select('id').single()
    expect(org.error).toBeNull()
    const later = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
    const event = await client.from('events').insert({
      organization_id: org.data.id, title: 'Local QR test event', description: 'Disposable browser fixture.',
      category: 'meetup', venue: 'Test hall', city: 'Bengaluru', timezone: 'Asia/Kolkata',
      capacity: 1, registration_closes_at: later(25), confirmation_deadline: later(50), starts_at: later(75),
    }).select('id').single()
    expect(event.error).toBeNull()
    expect((await client.from('events').update({ status: 'published' }).eq('id', event.data.id)).error).toBeNull()
    const registration = await guest.client.rpc('seat_action', { p_event_id: event.data.id, p_action: 'register' })
    expect(registration.data).toBe('confirmed')

    await signIn(attendeePage, `${origin}/attendee/tickets`, attendee)
    await attendeePage.getByRole('button', { name: 'Show QR ticket' }).press('Enter')
    const image = attendeePage.getByRole('img', { name: 'Admission QR code for Local QR test event' })
    await expect(image).toBeVisible()
    const hideQr = attendeePage.getByRole('button', { name: 'Hide QR ticket' })
    await expect(hideQr).toBeFocused()
    await hideQr.press('Enter')
    await expect(image).toHaveCount(0)
    const showQr = attendeePage.getByRole('button', { name: 'Show QR ticket' })
    await expect(showQr).toBeFocused()
    await showQr.press('Enter')
    await expect(image).toBeVisible()
    await expectAccessible(attendeePage)
    const qr = await image.getAttribute('src')
    const code = await attendeePage.getByLabel('Manual ticket code').inputValue()
    expect(qr).toMatch(/^data:image\/png;base64,/)
    expect(code).toMatch(/^SR5-[0-9a-f]{64}$/)

    await signIn(page, `${origin}/organizer/check-in?organization=${org.data.id}&event=${event.data.id}`, organizer)
    await expect(page.getByLabel('Event', { exact: true })).toHaveValue(event.data.id)
    const generatedCode = 'SR5-' + createHash('sha256').update('seatrelay-qr-quality-15').digest('hex')
    const generatedQr = await QRCode.toDataURL(generatedCode, { scale: 8, margin: 4, errorCorrectionLevel: 'M' })
    await page.getByLabel('Open QR image').setInputFiles({
      name: 'unknown-ticket.png', mimeType: 'image/png',
      buffer: Buffer.from(generatedQr.split(',')[1], 'base64'),
    })
    await expect(page.getByRole('alert')).toHaveText('This ticket is invalid for the selected event.')
    await page.getByLabel('Open QR image').setInputFiles({
      name: 'ticket.png', mimeType: 'image/png', buffer: Buffer.from(qr!.split(',')[1], 'base64'),
    })
    await expect(page.getByRole('heading', { name: 'Checked in', exact: true })).toBeVisible()
    await expect(page.getByText('Checked in · 1', { exact: true })).toBeVisible()
    await page.evaluate(() => {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true, value: async () => { throw new DOMException('No camera permission', 'NotAllowedError') },
      })
    })
    await page.getByRole('button', { name: 'Start camera' }).click()
    await expect(page.getByRole('alert')).toContainText('Camera unavailable')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Close camera' }).click()

    // This clean sample needs the fallback even in a camera frame.
    await showInCamera(page, generatedQr)
    await expect(page.getByRole('alert')).toHaveText('This ticket is invalid for the selected event.')
    await showInCamera(page, qr!)
    await expect(page.getByRole('heading', { name: 'Already checked in', exact: true })).toBeVisible()
    await expect.poll(() => page.evaluate(() =>
      (window as Window & { testTicketCameraStopped?: boolean }).testTicketCameraStopped,
    )).toBe(true)

    await page.getByLabel('Ticket code', { exact: true }).fill(code)
    await page.getByRole('button', { name: 'Verify ticket' }).click()
    await expect(page.getByLabel('Ticket code', { exact: true })).toHaveValue('')
    await expect(page.getByRole('heading', { name: 'Already checked in', exact: true })).toBeVisible()
    await expect(page.getByText('Checked in · 1', { exact: true })).toBeVisible()

    await attendeePage.reload()
    await expect(attendeePage.getByText('Checked in', { exact: true })).toBeVisible()
    await expect(attendeePage.getByRole('button', { name: 'Show QR ticket' })).toHaveCount(0)
    await attendeePage.goto(`${origin}/events/${event.data.id}`)
    await attendeePage.getByRole('button', { name: 'Cancel registration', exact: true }).click()
    await attendeePage.getByRole('button', { name: 'Confirm cancellation' }).click()
    await expect(attendeePage.getByText('You’ve already checked in. Your registration remains confirmed.')).toBeVisible()
    await attendeePage.goto(`${origin}/organizer/check-in?organization=${org.data.id}&event=${event.data.id}`)
    await expect(attendeePage.getByRole('heading', { name: 'Organizer access required' })).toBeVisible()
    await expect(attendeePage.getByRole('button', { name: 'Start camera' })).toHaveCount(0)

    await page.goto(`${origin}/organizer/check-in?organization=${org.data.id}&event=9e782f4c-1419-4add-a892-50a21d05299d`)
    await expect(page.getByRole('heading', { name: 'Event unavailable for check-in' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start camera' })).toHaveCount(0)
  } finally {
    await Promise.allSettled([attendeeContext.close(), page.close()])
    fixtures.cleanup()
  }
})
