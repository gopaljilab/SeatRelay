import { expect, test } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'

type MailSummary = { ID: string; To: { Address: string }[] }
type Mail = { Text: string }

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')

test('verifies a local account and manages organization membership', async ({ page, baseURL }) => {
  test.setTimeout(90_000)
  const origin = assertLoopback(baseURL).origin
  const fixtures = createFixtures()
  const owner = fixtures.account('browser-owner')
  const teammate = fixtures.account('browser-member')
  const organization = fixtures.organization(owner, 'browser-team')

  try {
    await page.goto('/organizer/settings')
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    await page.getByRole('link', { name: 'Create an account', exact: true }).click()
    await page.getByLabel('Display name').fill(owner.name)
    await page.getByLabel('Email address').fill(owner.email)
    await page.getByLabel('Password', { exact: true }).fill(owner.password)
    await page.getByRole('button', { name: 'Create account', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

    await page.getByRole('link', { name: 'Go to sign in' }).click()
    await page.getByLabel('Email address').fill(owner.email)
    await page.getByLabel('Password', { exact: true }).fill(owner.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Verify your email before signing in')

    const search = new URL('/api/v1/search', fixtures.mail)
    search.searchParams.set('query', `to:${owner.email}`)
    let messageId: string | undefined
    await expect.poll(async () => {
      const response = await fetch(search)
      expect(response.ok).toBe(true)
      const result = await response.json() as { messages: MailSummary[] }
      messageId = result.messages?.find(({ To }) => To.some(({ Address }) => Address === owner.email))?.ID
      return Boolean(messageId)
    }, { timeout: 10_000 }).toBe(true)

    const mailResponse = await fetch(new URL(`/api/v1/message/${encodeURIComponent(messageId!)}`, fixtures.mail))
    expect(mailResponse.ok).toBe(true)
    const message = await mailResponse.json() as Mail
    const link = message.Text.match(/https?:\/\/[^\s<>]+/g)?.find((text) => {
      const url = new URL(text)
      return url.origin === fixtures.api.origin && url.pathname === '/auth/verify-email'
    })
    expect(Boolean(link), 'The local verification email contains a link to Amplify Auth.').toBe(true)
    await page.goto(link!)
    await expect(page).toHaveURL((url) => url.origin === origin && url.pathname === '/sign-in')
    await page.getByLabel('Email address').fill(owner.email)
    await page.getByLabel('Password', { exact: true }).fill(owner.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(`${origin}/organizer/settings`)
    await expect(page.getByRole('heading', { name: 'Organization settings' })).toBeVisible()

    await page.getByLabel('Organization name').fill(organization.name)
    await page.getByLabel('Organization slug').fill(organization.slug)
    await page.getByRole('button', { name: 'Create organization' }).click()
    await expect(page.getByRole('heading', { name: organization.name })).toBeVisible()

    const member = await fixtures.verifiedAccount(teammate)
    const profile = await member.client.from('profiles').insert({ display_name: teammate.name })
    expect(profile.error).toBeNull()
    await page.getByLabel('Member account ID').fill(member.id)
    await page.getByRole('button', { name: 'Add member' }).click()
    const role = page.getByRole('combobox', { name: `Role for ${member.id}` })
    await expect(role).toHaveValue('member')
    await role.selectOption('organizer')
    await expect(role).toHaveValue('organizer')
    await page.getByRole('button', { name: `Remove ${member.id}` }).click()
    await expect(role).toHaveCount(0)

    await page.goto('/account')
    await page.getByLabel('Display name').fill('Updated demo name')
    await page.getByRole('button', { name: 'Save profile' }).click()
    await expect(page.getByRole('status')).toHaveText('Profile saved.')
    await page.reload()
    await expect(page.getByLabel('Display name')).toHaveValue('Updated demo name')
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page).toHaveURL(/\/sign-in/)
    await page.goto('/organizer/settings')
    await expect(page).toHaveURL(/\/sign-in\?next=/)
  } finally {
    await page.close()
    fixtures.cleanup()
  }
})
