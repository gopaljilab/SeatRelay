import assert from 'node:assert/strict'
import test from 'node:test'
import { createFixtures } from './local-fixtures.mjs'

function successful(response) {
  assert.equal(response.error, null)
  return response.data
}

function noWrite(response) {
  if (response.error) return
  assert.deepEqual(response.data, [], 'The request must not affect a row.')
}

const profileFor = (client, id) => client.from('profiles').select('user_id, display_name').eq('user_id', id)
const organizationFor = (client, id) => client.from('organizations').select('id, name').eq('id', id)
const membersFor = (client, id) => client.from('organization_members').select('user_id, role').eq('organization_id', id)

test('local Amplify Data API enforces account ownership and tenant isolation', async (t) => {
  const fixtures = createFixtures()
  try {
    const alice = fixtures.account('owner-a')
    const blake = fixtures.account('owner-b')
    const morgan = fixtures.account('member')
    const tenantA = fixtures.organization(alice, 'tenant-a')
    const tenantB = fixtures.organization(blake, 'tenant-b')
    const a = await fixtures.verifiedAccount(alice)
    const b = await fixtures.verifiedAccount(blake)
    const member = await fixtures.verifiedAccount(morgan)
    const anon = fixtures.makeClient()

    await t.test('anonymous clients cannot read or write private records', async () => {
      for (const table of ['profiles', 'organizations', 'organization_members']) {
        assert.ok((await anon.from(table).select()).error)
      }
      assert.ok((await anon.from('profiles').insert({ user_id: a.id, display_name: 'Anonymous' })).error)
    })

    await t.test('profiles are self-owned and personal fields are private', async () => {
      assert.ok((await a.client.from('profiles').insert({ user_id: member.id, display_name: 'Impersonated' })).error)
      successful(await a.client.from('profiles').insert({ display_name: 'Owner Alice' }))
      successful(await b.client.from('profiles').insert({ display_name: 'Owner Blake' }))
      successful(await member.client.from('profiles').insert({ display_name: 'Member Morgan' }))
      assert.deepEqual(successful(await profileFor(a.client, a.id)), [{ user_id: a.id, display_name: 'Owner Alice' }])
      assert.deepEqual(successful(await profileFor(b.client, a.id)), [])
      noWrite(await b.client.from('profiles').update({ display_name: 'Cross-tenant change' }).eq('user_id', a.id).select())
      assert.equal(successful(await profileFor(a.client, a.id))[0].display_name, 'Owner Alice')
      assert.ok((await a.client.from('profiles').update({ user_id: b.id }).eq('user_id', a.id)).error)
    })

    const orgA = successful(await a.client.from('organizations').insert(tenantA).select().single())
    const orgB = successful(await b.client.from('organizations').insert(tenantB).select().single())
    assert.equal(orgA.owner_id, a.id)
    assert.equal(orgB.owner_id, b.id)

    await t.test('owners can read and rename only organizations they own', async () => {
      assert.equal(successful(await organizationFor(a.client, orgA.id))[0].id, orgA.id)
      assert.deepEqual(successful(await organizationFor(a.client, orgB.id)), [])
      assert.deepEqual(successful(await organizationFor(b.client, orgA.id)), [])
      assert.deepEqual(successful(await organizationFor(member.client, orgA.id)), [])
      noWrite(await b.client.from('organizations').update({ name: 'Cross-tenant change' }).eq('id', orgA.id).select())
      assert.equal(successful(await organizationFor(a.client, orgA.id))[0].name, tenantA.name)
      successful(await a.client.from('organizations').update({ name: 'Renamed by owner' }).eq('id', orgA.id).select().single())
      assert.ok((await a.client.from('organizations').update({ owner_id: b.id }).eq('id', orgA.id)).error)
      assert.ok((await b.client.from('organizations').insert({ name: tenantB.name, slug: tenantB.slug, owner_id: a.id })).error)
    })

    await t.test('organization ownership controls member management', async () => {
      const membership = { organization_id: orgA.id, user_id: member.id, role: 'member' }
      assert.ok((await b.client.from('organization_members').insert(membership)).error)
      assert.ok((await member.client.from('organization_members').insert({ ...membership, role: 'organizer' })).error)
      assert.ok((await a.client.from('organization_members').insert({ ...membership, role: 'owner' })).error)
      successful(await a.client.from('organization_members').insert(membership).select().single())
      successful(await a.client.from('organization_members').insert({ ...membership, user_id: b.id }).select().single())
      assert.equal(successful(await membersFor(a.client, orgA.id)).length, 2)
      assert.deepEqual(successful(await membersFor(member.client, orgA.id)), [{ user_id: member.id, role: 'member' }])
      assert.deepEqual(successful(await membersFor(member.client, orgB.id)), [])
      assert.equal(successful(await organizationFor(member.client, orgA.id))[0].id, orgA.id)
      assert.deepEqual(successful(await organizationFor(member.client, orgB.id)), [])
      assert.deepEqual(successful(await profileFor(member.client, a.id)), [])
    })

    await t.test('members cannot escalate their role, mutate other memberships or edit the tenant', async () => {
      noWrite(await member.client.from('organization_members').update({ role: 'organizer' })
        .eq('organization_id', orgA.id).eq('user_id', member.id).select())
      noWrite(await b.client.from('organization_members').delete()
        .eq('organization_id', orgA.id).eq('user_id', member.id).select())
      noWrite(await member.client.from('organizations').update({ name: 'Member changed name' }).eq('id', orgA.id).select())
      assert.equal(successful(await membersFor(member.client, orgA.id))[0].role, 'member')
      assert.equal(successful(await organizationFor(a.client, orgA.id))[0].name, 'Renamed by owner')
      assert.ok((await a.client.from('organization_members').update({ organization_id: orgB.id })
        .eq('organization_id', orgA.id).eq('user_id', member.id)).error)
      assert.ok((await anon.rpc('owns_organization', { target_id: orgA.id })).error)
      assert.ok((await b.client.rpc('owns_organization', { target_id: orgA.id })).error)
    })

    await t.test('owner role changes are visible and revocation removes access immediately', async () => {
      successful(await a.client.from('organization_members').update({ role: 'organizer' })
        .eq('organization_id', orgA.id).eq('user_id', member.id).select().single())
      assert.equal(successful(await membersFor(member.client, orgA.id))[0].role, 'organizer')
      successful(await a.client.from('organization_members').delete()
        .eq('organization_id', orgA.id).eq('user_id', member.id).select().single())
      assert.deepEqual(successful(await organizationFor(member.client, orgA.id)), [])
      assert.deepEqual(successful(await membersFor(member.client, orgA.id)), [])
      assert.equal(successful(await organizationFor(b.client, orgA.id))[0].id, orgA.id)
    })
  } finally {
    fixtures.cleanup()
  }
})
