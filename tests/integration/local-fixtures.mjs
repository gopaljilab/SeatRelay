import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createClient } from '@aws-amplifygen3/backend-client-js'

function awsLocal(...args) {
  return JSON.parse(execFileSync('aws', ['amplifygen3', 'local', ...args, '--output', 'json'], {
    encoding: 'utf8',
    env: { ...process.env, AWS_PAGER: '', AWS_AMPLIFY_TELEMETRY: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
  }))
}

export function assertLoopback(url) {
  const parsed = new URL(url)
  assert.equal(parsed.protocol, 'http:', 'Use the local Amplify stack over loopback HTTP.')
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname), 'Only loopback URLs are allowed.')
  return parsed
}

export function createFixtures() {
  const { ok, data } = awsLocal('status')
  assert.equal(ok, true, 'Start the official local stack first.')
  const api = assertLoopback(data.endpoint)
  const mail = assertLoopback(data.mail.ui)
  assert.equal(data.publishable_key, 'hpk_v1.local')
  const accounts = []
  const organizations = []
  const nonce = randomBytes(5).toString('hex')
  const makeClient = () => createClient(api.origin, data.publishable_key)

  return {
    api,
    mail,
    makeClient,

    account(label) {
      assert.match(label, /^[a-z0-9-]+$/)
      const fixture = {
        email: `seatrelay-${label}-${nonce}@example.test`,
        password: randomBytes(24).toString('base64url'),
        name: `SeatRelay test ${label}`,
      }
      accounts.push(fixture)
      return fixture
    },

    organization(account, label) {
      assert.ok(accounts.includes(account), 'An organization fixture must belong to this run.')
      assert.match(label, /^[a-z0-9-]+$/)
      const slug = `seatrelay-${label}-${nonce}`
      organizations.push({ email: account.email, slug })
      return { name: `SeatRelay test ${label}`, slug }
    },

    async verifiedAccount(fixture) {
      assert.ok(accounts.includes(fixture), 'Use a disposable account from this run.')
      const result = execFileSync('aws', [
        'amplifygen3', 'local', 'backend', 'user', 'create',
        '--email', fixture.email, '--name', fixture.name, '--email-verified', '--output', 'json',
      ], {
        input: fixture.password + '\n',
        encoding: 'utf8',
        env: { ...process.env, AWS_PAGER: '', AWS_AMPLIFY_TELEMETRY: '0' },
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 30_000,
      })
      const created = JSON.parse(result)
      assert.equal(created.Email, fixture.email)
      assert.equal(created.EmailVerified, true)
      const client = makeClient()
      const signedIn = await client.auth.signIn.email({ email: fixture.email, password: fixture.password })
      assert.equal(signedIn.error, null, 'Disposable verified account can sign in.')
      assert.ok(signedIn.data.session?.user?.id)
      return { client, id: signedIn.data.session.user.id }
    },

    expireOffer(fixtureOrganization, offerId) {
      const fixture = organizations.find(({ slug }) => slug === fixtureOrganization.slug)
      assert.ok(fixture, 'Only this run’s fixture organizations may be edited.')
      assert.match(offerId, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
      const rows = awsLocal('db', 'query', `
        update public.seat_offers as offer
        set created_at = clock_timestamp() - interval '2 minutes',
            expires_at = clock_timestamp() - interval '1 second'
        from public.events as event, public.organizations as organization, auth."user" as account
        where offer.id = '${offerId}' and offer.status = 'active'
          and offer.event_id = event.id and event.organization_id = organization.id
          and organization.owner_id = account.id
          and organization.slug = '${fixture.slug}' and account.email = '${fixture.email}'
        returning offer.id
      `)
      assert.deepEqual(rows, [{ id: offerId }])
    },

    agePublishedEvents(fixtureOrganization, eventIds) {
      const fixture = organizations.find(({ slug }) => slug === fixtureOrganization.slug)
      assert.ok(fixture, 'Only this run’s fixture organizations may be edited.')
      assert.ok(eventIds.length > 0)
      for (const id of eventIds) assert.match(id, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
      // The schedule guard prevents backdating live events. Suspend that trigger only
      // inside this atomic fixture statement. The DDL lock keeps it invisible to other sessions.
      awsLocal('db', 'query', `
        do $fixture$
        declare changed integer;
        begin
          perform set_config('lock_timeout', '5s', true);
          alter table public.events disable trigger events_apply_rules;
          update public.events as event
          set starts_at = now() - interval '2 days', confirmation_deadline = now() - interval '49 hours',
              registration_closes_at = now() - interval '50 hours', published_at = now() - interval '3 days'
          from public.organizations as organization, auth."user" as account
          where event.id in (${eventIds.map((id) => `'${id}'`).join(', ')}) and event.status = 'published'
            and event.organization_id = organization.id and organization.owner_id = account.id
            and organization.slug = '${fixture.slug}' and account.email = '${fixture.email}';
          get diagnostics changed = row_count;
          if changed <> ${eventIds.length} then raise exception 'Could not age every disposable event'; end if;
          alter table public.events enable trigger events_apply_rules;
        end $fixture$;
      `)
    },

    cleanup() {
      const failures = []
      if (organizations.length > 0) {
        // Slugs and email addresses are constructed exclusively from validated labels and a run nonce.
        const fixturePairs = organizations.map(({ email, slug }) => `('${email}', '${slug}')`).join(', ')
        try {
          awsLocal('db', 'query', `
            with fixtures(email, slug) as (values ${fixturePairs})
            delete from public.organizations as organization
            using fixtures, auth."user" as account
            where organization.slug = fixtures.slug
              and organization.owner_id = account.id
              and account.email = fixtures.email
            returning organization.id
          `)
        } catch {
          failures.push('Could not remove this run’s organization fixtures.')
        }
      }

      for (const { email } of accounts) {
        try {
          awsLocal('backend', 'user', 'delete', '--email', email, '--yes')
          console.info(`Removed disposable local account ${email}`)
        } catch (error) {
          const details = String(error.stderr)
          if (!/user_not_found|not found|no sign-in user has the email/i.test(details)) {
            failures.push(`Could not remove disposable account ${email}.`)
          }
        }
      }
      assert.deepEqual(failures, [])
    },
  }
}
