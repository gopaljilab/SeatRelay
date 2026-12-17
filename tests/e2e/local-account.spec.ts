import { expect, test } from '@playwright/test'
import { assertLoopback, createFixtures } from '../integration/local-fixtures.mjs'

type MailSummary = { ID: string; To: { Address: string }[] }
type Mail = { Text: string }

test.skip(!process.env.SEATRELAY_TEST_URL, 'Requires the frontend started by aws amplifygen3 local run.')

test('verifies a local account and manages organization membership', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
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

    await page.getByRole('button',{name:'Invitations'}).click()
    await page.getByLabel('Teammate email').fill(teammate.email)
    await page.getByRole('button',{name:'Invite teammate'}).click()
    await expect(page.getByText(teammate.email,{exact:false})).toBeVisible()
    const invites=await member.client.rpc('team_invitations')
    expect(invites.data).toHaveLength(1)
    await page.getByRole('button',{name:'Revoke',exact:true}).click()
    await expect(page.getByText(/No pending invitations/)).toBeVisible()
    await page.getByRole('tab',{name:'Organization details'}).click()
    await page.getByLabel('Organization name').fill('Renamed team')
    await page.getByRole('button',{name:'Save organization'}).click()
    await expect(page.getByText('Organization saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading',{name:'Renamed team'})).toBeVisible()
    await page.goto('/account')
    await page.getByLabel('Display name').fill('Updated demo name')
    await page.getByRole('button', { name: 'Save profile' }).click()
    await expect(page.getByRole('status')).toHaveText('Profile saved.')
    await page.reload()
    await expect(page.getByLabel('Display name')).toHaveValue('Updated demo name')
    await page.getByRole('tab',{name:'Notifications'}).click()
    await page.getByLabel(/Registration emails/).check()
    await expect(page.getByText('Preference saved.')).toBeVisible()
    await page.reload()
    await page.getByRole('tab',{name:'Notifications'}).click()
    await expect(page.getByLabel(/Registration emails/)).toBeChecked()
    for(const all of [false,true]){
      const device=fixtures.makeClient()
      expect((await device.auth.signIn.email({email:owner.email,password:owner.password})).error).toBeNull()
      await page.reload()
      await page.getByRole('tab',{name:'Account & security'}).click()
      await expect(page.getByText('This device',{exact:true})).toBeVisible()
      await page.getByRole('button',{name:all?'Sign out other devices':'Revoke',exact:true}).click()
      await page.getByRole('button',{name:all?'Confirm sign out others':'Confirm revoke'}).click()
      await expect(page.getByText(all?'Signed out other devices.':'Session revoked.')).toBeVisible()
      await expect(page.getByRole('button',{name:'Revoke',exact:true})).toHaveCount(0)
    }
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page).toHaveURL(/\/sign-in/)
    await page.goto('/organizer/settings')
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    await page.getByText('Forgot password?').click()
    await expect(page.getByRole('heading',{name:'Reset password'})).toBeVisible()
    await page.getByLabel('Email address').fill(owner.email)
    await page.getByText('Send reset link').click()
    await expect(page.getByRole('status')).toContainText('check your email')
    let resetLink=''
    await expect.poll(async()=>{
      const result=await (await fetch(search)).json()
      for(const summary of result.messages){
        const mail=await (await fetch(new URL('/api/v1/message/'+summary.ID,fixtures.mail))).json()
        resetLink=mail.Text.match(/https?:\/\/[^\s<>]+/g)?.find((link:string)=>{
          const target=new URL(link)
          return (target.origin===fixtures.api.origin && target.pathname.includes('reset-password')) ||
            (target.origin===origin && target.searchParams.has('token'))
        }) ?? ''
        if(resetLink) break
      }
      return Boolean(resetLink)
    },{timeout:12000}).toBe(true)
    await page.goto(resetLink)
    await page.getByLabel('New password').fill(owner.password+'X')
    await page.getByText('Update password').click()
    await expect(page.getByRole('status')).toContainText('Password updated')
    await page.getByText('Back to sign in').click()
    await page.getByLabel('Email address').fill(owner.email)
    await page.getByLabel('Password',{exact:true}).fill(owner.password+'X')
    await page.getByRole('button',{name:'Sign in',exact:true}).click()
    await expect(page).toHaveURL(origin+'/attendee')
  } finally {
    await page.close()
    fixtures.cleanup()
  }
})
