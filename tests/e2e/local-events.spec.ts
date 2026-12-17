import { expect, test } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')

test('creates, edits, publishes and cancels an organization event', async ({ page, browser, baseURL }) => {
  test.setTimeout(75_000)
  const origin = assertLoopback(baseURL).origin
  const fixtures = createFixtures()
  const owner = fixtures.account('event-browser')
  const organization = fixtures.organization(owner, 'event-browser-org')
  const visitor = await browser.newPage()
  const draftTitle = `${organization.slug} draft`
  const publishedTitle = `${organization.slug} updated`
  const eventTime = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16)

  try {
    const { client } = await fixtures.verifiedAccount(owner)
    expect((await client.from('profiles').insert({ display_name: owner.name })).error).toBeNull()
    expect((await client.from('organizations').insert(organization)).error).toBeNull()

    await page.goto('/organizer/events/new')
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    await page.getByLabel('Email address').fill(owner.email)
    await page.getByLabel('Password', { exact: true }).fill(owner.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(`${origin}/organizer/events/new`)
    await expect(page.getByLabel('Organization')).toHaveText(organization.name)

    await page.getByLabel('Event title').fill(draftTitle)
    const upload=page.getByLabel('Cover image')
    await upload.setInputFiles('public/favicon.svg')
    await expect(page.getByText(/Choose a valid, smaller/)).toBeVisible()
    await upload.setInputFiles('public/code-jam.jpg')
    await expect(page.getByText('Remove cover')).toBeVisible()
    await page.getByLabel('Visibility').selectOption('unlisted')
    await page.getByLabel('Description').fill('A local event accessibility and lifecycle demonstration.')
    await page.getByLabel('Venue').fill('Test auditorium')
    await page.getByLabel('Event time zone').fill('UTC')
    await page.getByLabel('Event start').fill(eventTime(3))
    await page.getByLabel('Registration closes').fill(eventTime(1))
    await page.getByLabel('Confirmation deadline').fill(eventTime(2))
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]+\/edit$/)
    await expect(page.getByRole('heading', { name: draftTitle })).toBeVisible()

    const eventId = new URL(page.url()).pathname.split('/')[3]
    const eventUrl = `${origin}/events/${eventId}`
    await visitor.goto(eventUrl)
    await expect(visitor.getByRole('heading', { name: 'Event unavailable' })).toBeVisible()

    await expect(page.getByLabel('Visibility')).toHaveValue('unlisted')
    await expect(page.getByText('Remove cover')).toBeVisible()
    await upload.setInputFiles('public/badges.png')
    await expect(page.getByText('Remove cover')).toBeEnabled()
    await page.getByLabel('Visibility').selectOption('public')
    await page.getByLabel('Event title').fill(publishedTitle)
    await expect(page.getByRole('button', { name: 'Publish event' })).toBeDisabled()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible()
    await page.getByRole('button', { name: 'Publish event' }).click()
    await expect(page.getByRole('status')).toHaveText('Event published.')

    await visitor.goto(`${origin}/events`)
    await visitor.getByLabel('Event title').fill(publishedTitle)
    await visitor.getByLabel('City').fill('Bengaluru')
    await visitor.getByLabel('Category', { exact: true }).selectOption('meetup')
    await visitor.getByRole('button', { name: 'Search events' }).click()
    await expect(visitor).toHaveURL((url) => url.searchParams.get('title') === publishedTitle && url.searchParams.get('category') === 'meetup')
    const filteredUrl = visitor.url()
    const listing = visitor.getByRole('article').filter({ hasText: publishedTitle })
    await listing.getByRole('link', { name: 'Event details' }).click()
    await expect(visitor).toHaveURL(eventUrl)
    await expect(visitor.getByRole('heading', { name: publishedTitle })).toBeVisible()
    await expect(visitor.locator('.att-detail-main .att-photo')).toHaveCSS('background-image',/data:image\/jpeg;base64/)
    await page.getByText('Remove cover').click()
    await page.getByRole('button',{name:'Save changes'}).click()
    await expect(page.getByText('Changes saved.',{exact:true})).toBeVisible()
    await visitor.reload()
    await expect(visitor.locator('.att-detail-main .att-photo')).toHaveCSS('background-image',/communities.jpg/)
    const eventInfo = visitor.getByRole('complementary', { name: 'Event information' })
    await expect(eventInfo.getByText('Test auditorium', { exact: true })).toBeVisible()
    await expect(eventInfo.getByText('Bengaluru', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Cancel event', exact: true }).click()
    await page.getByRole('button', { name: 'Keep event' }).click()
    await visitor.reload()
    await expect(visitor.getByRole('heading', { name: publishedTitle })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel event', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm cancellation' }).click()
    await expect(page.getByRole('status')).toHaveText('Event canceled.')
    await expect(page.getByLabel('Event title')).toBeDisabled()
    await visitor.reload()
    await expect(visitor.getByRole('heading', { name: 'Event unavailable' })).toBeVisible()
    await visitor.goto(filteredUrl)
    await expect(visitor.getByRole('heading', { name: 'No upcoming events found' })).toBeVisible()

    await page.getByRole('link', { name: 'Organization events', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Organization events' })).toContainText(publishedTitle)
  } finally {
    await visitor.close()
    await page.close()
    fixtures.cleanup()
  }
})
