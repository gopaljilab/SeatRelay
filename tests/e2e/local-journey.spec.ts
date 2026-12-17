import {readFile} from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expect, test, type Page } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'
import { expectAccessible } from './axe'

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')
const run = promisify(execFile)

function visit(page: Page, path: string) {
  return page.goto(path, { waitUntil: 'domcontentloaded' })
}

async function deliverEventMail(origin: string, eventId: string) {
  const { stdout } = await run(process.execPath, ['scripts/local-mail-worker.mjs', '--once', `--event=${eventId}`], {
    env: { ...process.env, SEATRELAY_LOCAL_APP_URL: origin }, timeout: 30_000,
  })
  return JSON.parse(stdout) as { delivered: number; deferred: number }
}

async function findMail(mail: URL, recipient: string, subject: string) {
  const search = new URL('/api/v1/search', mail)
  search.searchParams.set('query', `to:${recipient}`)
  const response = await fetch(search)
  expect(response.ok).toBe(true)
  const { messages } = await response.json() as { messages?: { ID: string; Subject: string }[] }
  return (messages ?? []).filter((message) => message.Subject === subject)
}

async function signIn(page: Page, account: { email: string; password: string }) {
  await page.getByLabel('Email address').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

test('takes a seat from organizer setup to waitlist recovery, QR admission and reporting', async ({ page, browser, baseURL, isMobile, hasTouch }) => {
  const idle=process.env.SEATRELAY_IDLE_REHEARSAL==='1'
  test.setTimeout(240_000)
  const origin = assertLoopback(baseURL).origin
  const fixtures = createFixtures()
  const owner = fixtures.account('journey-owner')
  const first = fixtures.account('journey-first')
  const next = fixtures.account('journey-next')
  const middle=idle ? fixtures.account('journey-middle') : undefined
  const organization = fixtures.organization(owner, 'journey-team')
  const outside = fixtures.organization(first, 'journey-outside')
  const title = `${organization.slug} meetup`
  const options = { baseURL: origin, viewport: page.viewportSize() ?? undefined, isMobile, hasTouch }
  const firstContext = await browser.newContext(options)
  const nextContext = await browser.newContext(options)
  const firstPage = await firstContext.newPage()
  const nextPage = await nextContext.newPage()
  const later = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString().slice(0, 16)

  try {
    if(middle){
      for(const account of [owner,first,middle,next]){
        await visit(page,'/sign-up')
        await page.getByLabel('Display name').fill(account.name)
        await page.getByLabel('Email address').fill(account.email)
        await page.getByLabel('Password',{exact:true}).fill(account.password)
        await page.getByRole('button',{name:'Create account',exact:true}).click()
        await expect(page.getByRole('heading',{name:'Check your email'})).toBeVisible()
        const search=new URL('/api/v1/search',fixtures.mail)
        search.searchParams.set('query','to:'+account.email)
        let id=''
        await expect.poll(async()=>{
          id=(await (await fetch(search)).json()).messages?.[0]?.ID
          return !!id
        }).toBe(true)
        const mail=await (await fetch(new URL('/api/v1/message/'+id,fixtures.mail))).json()
        const url=new URL(mail.Text.match(/https?:\/\/[^\s<>]+/)[0])
        expect(url.origin).toEqual(fixtures.api.origin)
        expect(url.pathname).toEqual('/auth/verify-email')
        await page.goto(url.href)
        await expect(page).toHaveURL(/sign-in/)
      }
      const client=fixtures.makeClient()
      expect((await client.auth.signIn.email({email:first.email,password:first.password})).error).toBeNull()
      expect((await client.from('profiles').insert({display_name:first.name})).error).toBeNull()
      expect((await client.from('organizations').insert(outside)).error).toBeNull()
    } else {
    await fixtures.verifiedAccount(owner)
    const outsideOwner = await fixtures.verifiedAccount(first)
    await fixtures.verifiedAccount(next)
    expect((await outsideOwner.client.from('profiles').insert({ display_name: first.name })).error).toBeNull()
    expect((await outsideOwner.client.from('organizations').insert(outside)).error).toBeNull()

    }
    await visit(page, '/')
    await page.locator('#product').getByRole('link', { name: 'Create an event' }).click()
    await signIn(page, owner)
    await page.getByRole('link', { name: 'Set up an organization' }).click()
    await page.getByLabel('Organization name').fill(organization.name)
    await page.getByLabel('Organization slug').fill(organization.slug)
    await page.getByRole('button', { name: 'Create organization' }).click()
    await page.getByRole('link', { name: 'Create an event' }).click()
    await page.getByLabel('Event title').fill(title)
    await page.getByLabel('Description').fill('A local attendee and organizer journey.')
    await page.getByLabel('Venue').fill('Test auditorium')
    await page.getByLabel('Capacity', { exact: true }).fill('1')
    if(idle) await page.getByLabel('Offer window (minutes)').fill('1')
    await page.getByLabel('Event time zone').fill('UTC')
    await page.getByLabel('Event start').fill(later(3))
    await page.getByLabel('Registration closes').fill(later(1))
    await page.getByLabel('Confirmation deadline').fill(later(2))
    await page.getByRole('button', { name: 'Save draft' }).click()
    await page.getByRole('button', { name: 'Publish event' }).click()
    const publicLink = page.getByRole('link', { name: 'View public event' })
    await expect(publicLink).toBeVisible()
    await page.getByRole('button',{name:'Pause registration',exact:true}).click()
    await expect(page.getByText('Registration paused.',{exact:true})).toBeVisible()
    await page.reload()
    await page.getByRole('button',{name:'Resume registration'}).click()
    await expect(page.getByText('Registration resumed.',{exact:true})).toBeVisible()
    const eventPath = (await publicLink.getAttribute('href'))!
    const eventId = eventPath.slice('/events/'.length)
    await publicLink.click()
    await expect(page.getByText('You manage this event.', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Register for this event' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Manage this event' }).click()
    await expect(page.getByRole('link', { name: 'Switch to attendee' })).toBeVisible()

    await visit(firstPage, eventPath)
    await firstPage.getByRole('link', { name: 'Sign in to register' }).click()
    await signIn(firstPage, first)
    await firstPage.getByRole('button', { name: 'Register for this event' }).click()
    await expect(firstPage.getByRole('link', { name: 'Open digital ticket' })).toBeVisible()

    if(middle){
      const b=await browser.newPage(options)
      try {
        await visit(b,eventPath)
        await b.getByRole('link',{name:'Sign in to register'}).click()
        await signIn(b,middle)
        await b.getByRole('button',{name:'Register for this event'}).click()
        await expect(b.getByText('You’re number 1 on the waitlist.')).toBeVisible()
      } finally {await b.close()}
    }
    await visit(nextPage, '/sign-in')
    await signIn(nextPage, next)
    await expect(nextPage).toHaveURL(`${origin}/attendee`)
    await expect(nextPage.getByText('No upcoming confirmed event.')).toBeVisible()
    await expect(nextPage.getByRole('link', { name: 'Browse events' })).toBeVisible()
    await expect(nextPage.getByRole('link', { name: 'Switch to organizer' })).toHaveCount(0)
    await nextPage.locator('#content').getByRole('link', { name: 'Discover events' }).click()
    await nextPage.getByLabel('Event title').fill(title)
    await nextPage.getByRole('button', { name: 'Search events' }).click()
    await nextPage.getByRole('article').filter({ hasText: title }).getByRole('link', { name: 'Event details' }).click()
    await nextPage.getByRole('button', { name: 'Register for this event' }).click()
    await expect(nextPage.getByText(middle?'You’re number 2 on the waitlist.':'You’re number 1 on the waitlist.')).toBeVisible()

    await page.getByRole('link', { name: 'Organization events', exact: true }).click()
    await page.getByRole('link', { name: `Seat activity for ${title}` }).click()
    const activityPath = new URL(page.url()).pathname
    const allocation = page.getByRole('region', { name: 'Seat allocation' })
    const recentActivity = page.getByRole('region', { name: 'Recent activity' })
    const joins=recentActivity.getByText('Attendee joined the waitlist')
    await expect(joins).toHaveCount(middle?2:1,{timeout:15000})
    await expect(joins.first()).toBeVisible()
    if(middle) await expect(joins.nth(1)).toBeVisible()
    await expectAccessible(page)

    await firstPage.getByRole('button', { name: 'Cancel registration', exact: true }).click()
    await firstPage.getByRole('button', { name: 'Confirm cancellation' }).click()
    await expect(firstPage.getByText('Your registration has been canceled.', { exact: true })).toBeVisible()
    await expect(recentActivity.getByText('Seat offered to the next attendee')).toBeVisible({ timeout: 10_000 })
    const counts = page.locator('dl[aria-label="Seat counts"]')
    await expect(counts.locator('div').filter({ hasText: 'Waiting' }).locator('dd')).toContainText('1 active offers')
    if(middle){
      const subject='Seat offer for '+title
      await expect.poll(async()=> (await findMail(fixtures.mail,middle.email,subject)).length,{timeout:30000}).toBe(1)
      const b=await browser.newPage(options)
      try {
        await visit(b,'/sign-in')
        await signIn(b,middle)
        await expect(b).toHaveURL(origin+'/attendee')
        await visit(b,'/attendee/notifications')
        await expect(b.getByText('Seat offer for '+title)).toBeVisible()
      } finally { await b.close() }
      await Promise.all([page,firstPage,nextPage].map(p=>p.goto('about:blank')))
      await expect.poll(async()=> (await findMail(fixtures.mail,next.email,subject)).length,{timeout:95000,intervals:[3000]}).toBe(1)
      await visit(page,activityPath)
    } else expect(await deliverEventMail(origin, eventId)).toEqual({ delivered: 1, deferred: 0 })
    expect(await deliverEventMail(origin, eventId)).toEqual({ delivered: 0, deferred: 0 })
    const offers = await findMail(fixtures.mail, next.email, `Seat offer for ${title}`)
    expect(offers).toHaveLength(1)
    const offerEmail = await fetch(new URL(`/api/v1/message/${encodeURIComponent(offers[0].ID)}`, fixtures.mail))
    expect(offerEmail.ok).toBe(true)
    const { Text } = await offerEmail.json() as { Text: string }
    const offerLink = `${origin}/attendee/offers?event=${eventId}`
    expect(Text).toContain(offerLink)
    await visit(firstPage, activityPath)
    await expect(firstPage.getByRole('heading', { name: 'Event unavailable' })).toBeVisible()
    await expect(firstPage.getByRole('region', { name: 'Seat allocation' })).toHaveCount(0)

    await visit(nextPage, '/attendee')
    const waitlistsCard = nextPage.locator('section').filter({ has: nextPage.getByRole('heading', { name: 'Waitlists and offers' }) })
    await expect(waitlistsCard).toContainText(/0\s*waitlist places/)
    await expect(waitlistsCard).toContainText(/1\s*active offer/)
    await visit(nextPage, offerLink)
    await expect(nextPage.getByRole('link', { name: 'View all offers' })).toBeVisible()
    await expect(nextPage.getByRole('timer', { name: 'Time left to accept' })).toContainText(/\dm \d{2}s left/)
    await nextPage.getByRole('button', { name: 'Accept seat' }).click()
    await expect(nextPage.getByText(`Your seat for ${title} is confirmed.`, { exact: true })).toBeVisible()
    await nextPage.getByRole('link', { name: 'Open digital ticket' }).click()
    await expect(nextPage).toHaveURL(`${origin}/attendee/tickets?event=${eventId}`)
    await nextPage.getByRole('button', { name: 'Show QR ticket' }).click()
    await expect(nextPage.getByRole('img', { name: `Admission QR code for ${title}` })).toBeVisible()
    const code = await nextPage.getByLabel('Manual ticket code').inputValue()

    await page.getByRole('link', { name: 'Open check-in' }).click()
    await expect(page.getByLabel('Event', { exact: true })).toHaveValue(eventId)
    for (const outcome of ['Checked in', 'Already checked in']) {
      await page.getByLabel('Ticket code', { exact: true }).fill(code)
      await page.getByRole('button', { name: 'Verify ticket' }).click()
      await expect(page.getByRole('heading', { name: outcome, exact: true })).toBeVisible()
    }

    const menu = page.getByRole('button', { name: 'Workspace menu', exact: true })
    if (await menu.isVisible()) {
      await menu.press('Enter')
      await expect(menu).toHaveAttribute('aria-expanded', 'true')
      await menu.press('Escape')
      await expect(menu).toHaveAttribute('aria-expanded', 'false')
      await expect(menu).toBeFocused()
      await menu.click()
    }
    await page.getByRole('link', { name: 'Event analytics', exact: true }).click()
    const metrics = page.locator('dl[aria-label="Organization metrics"]')
    await expect(metrics.locator('div').filter({ hasText: 'Recorded check-ins' }).locator('dd .org-stat-value')).toHaveText('1')
    await expect(metrics.locator('div').filter({ hasText: 'Recovered seats' }).locator('dd .org-stat-value')).toHaveText('1')

    await page.reload()
    const download=page.waitForEvent('download')
    await page.getByRole('button',{name:'Export CSV'}).click()
    const csv=await readFile(await (await download).path(),'utf8')
    for(const line of ['Confirmed attendees,1','Recorded check-ins,1','Recovered seats (accepted offers),1','Active offers,0','Available seats,0']){
      expect(csv).toContain('Summary,'+line)
    }
    await visit(nextPage, '/attendee/notifications')
    await expect(nextPage.getByRole('link', { name: 'View current offers' })).toHaveCount(0)
    await nextPage.getByRole('link', { name: 'Review your events' }).click()
    await expect(nextPage.getByText('Your seat is confirmed.', { exact: true })).toBeVisible()
    await expectAccessible(nextPage)

    await visit(page, activityPath)
    await expect(allocation.getByRole('progressbar', { name: 'Check-ins against venue capacity' })).toHaveAttribute('value', '1')
    await page.getByRole('link', { name: 'Edit event' }).click()
    await page.getByRole('button', { name: 'Cancel event', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm cancellation' }).click()
    await expect(page.getByRole('status')).toHaveText('Event canceled.')
    if(middle) await expect.poll(async()=> (await findMail(fixtures.mail,next.email,'Event canceled: '+title)).length,{timeout:30000}).toBe(1)
    else expect(await deliverEventMail(origin, eventId)).toEqual({ delivered: 1, deferred: 0 })
    expect(await findMail(fixtures.mail, next.email, `Event canceled: ${title}`)).toHaveLength(1)
    expect(await findMail(fixtures.mail, first.email, `Event canceled: ${title}`)).toHaveLength(0)
  } finally {
    await Promise.allSettled([firstContext.close(), nextContext.close(), page.close()])
    fixtures.cleanup()
  }
})
