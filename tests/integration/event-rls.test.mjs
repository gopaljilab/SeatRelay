import assert from 'node:assert/strict'
import test from 'node:test'
import { createFixtures } from './local-fixtures.mjs'

function checked(response) {
  assert.equal(response.error, null)
  return response.data
}

function blocked(response) {
  if (!response.error) assert.deepEqual(response.data, [], 'The request must not affect a row.')
}

function eventValues(organizationId) {
  const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString()
  return {
    organization_id: organizationId,
    title: 'SeatRelay event policy test',
    description: 'A disposable event for testing database policy behavior.',
    category: 'meetup',
    venue: 'Test hall',
    city: 'Bengaluru',
    capacity: 50,
    timezone: 'Asia/Kolkata',
    registration_closes_at: inDays(1),
    confirmation_deadline: inDays(2),
    starts_at: inDays(3),
  }
}

const publishedProjection = 'id,title,status'
const findEvent = (client, id) => client.from('events').select(publishedProjection).eq('id', id)
const change = (client, id, values) => client.from('events').update(values).eq('id', id).select(publishedProjection)

test('Gen 3 enforces event visibility, tenant writes and lifecycle rules', async (t) => {
  const fixtures = createFixtures()
  try {
    const ownerA = fixtures.account('event-owner-a')
    const ownerB = fixtures.account('event-owner-b')
    const organizer = fixtures.account('event-organizer')
    const member = fixtures.account('event-member')
    const tenantA = fixtures.organization(ownerA, 'event-tenant-a')
    const tenantB = fixtures.organization(ownerB, 'event-tenant-b')
    const a = await fixtures.verifiedAccount(ownerA)
    const b = await fixtures.verifiedAccount(ownerB)
    const staff = await fixtures.verifiedAccount(organizer)
    const reader = await fixtures.verifiedAccount(member)
    const anon = fixtures.makeClient()
    for (const user of [a, b, staff, reader]) {
      checked(await user.client.from('profiles').insert({ display_name: 'Event test profile' }))
    }
    const orgA = checked(await a.client.from('organizations').insert(tenantA).select('id').single())
    const orgB = checked(await b.client.from('organizations').insert(tenantB).select('id').single())
    checked(await a.client.from('organization_members').insert([
      { organization_id: orgA.id, user_id: staff.id, role: 'organizer' },
      { organization_id: orgA.id, user_id: reader.id, role: 'member' },
    ]))

    const values = eventValues(orgA.id)
    const draft = checked(await staff.client.from('events').insert(values).select().single())
    const privateB = checked(await b.client.from('events').insert(eventValues(orgB.id)).select().single())
    assert.equal(draft.status, 'draft')

    await t.test('only owners and delegated organizers can access drafts or create events', async () => {
      assert.deepEqual(checked(await findEvent(anon, draft.id)), [])
      assert.deepEqual(checked(await findEvent(reader.client, draft.id)), [])
      assert.deepEqual(checked(await findEvent(b.client, draft.id)), [])
      assert.deepEqual(checked(await findEvent(staff.client, privateB.id)), [])
      assert.equal(checked(await findEvent(a.client, draft.id)).length, 1)
      assert.equal(checked(await findEvent(staff.client, draft.id)).length, 1)
      assert.ok((await anon.from('events').insert(values)).error)
      assert.ok((await reader.client.from('events').insert(values)).error)
      assert.ok((await b.client.from('events').insert(values)).error)
      assert.ok((await staff.client.from('events').insert({ ...values, organization_id: orgB.id })).error)
      assert.ok((await a.client.from('events').insert({ ...values, status: 'published' })).error)
    })

    await t.test('PostgreSQL rejects invalid schedules, capacity, time zones and late publishing', async () => {
      assert.ok((await a.client.from('events').insert({ ...values, capacity: 0 })).error)
      assert.ok((await a.client.from('events').insert({ ...values, timezone: 'SeatRelay/Invalid' })).error)
      assert.ok((await a.client.from('events').insert({ ...values, confirmation_deadline: values.starts_at })).error)
      const now = Date.now()
      const outdated = checked(await a.client.from('events').insert({
        ...values,
        starts_at: new Date(now + 3_600_000).toISOString(),
        registration_closes_at: new Date(now - 3_600_000).toISOString(),
        confirmation_deadline: new Date(now + 1_800_000).toISOString(),
      }).select('id').single())
      assert.ok((await change(a.client, outdated.id, { status: 'published' })).error)
      assert.deepEqual(checked(await findEvent(anon, outdated.id)), [])
    })

    await t.test('publishing reveals the event but never grants management access', async () => {
      blocked(await change(reader.client, draft.id, { status: 'published' }))
      blocked(await change(b.client, draft.id, { status: 'published' }))
      assert.equal(checked(await change(staff.client, draft.id, { status: 'published' }))[0].status, 'published')
      for (const client of [anon, b.client, reader.client]) {
        assert.equal(checked(await findEvent(client, draft.id))[0].status, 'published')
      }
      assert.ok((await anon.from('events').select('organization_id,revision').eq('id', draft.id)).error)
      assert.ok((await change(anon, draft.id, { title: 'Anonymous update' })).error)
      blocked(await change(b.client, draft.id, { title: 'Unauthorized title' }))
      blocked(await change(reader.client, draft.id, { status: 'canceled' }))
      assert.ok((await change(a.client, draft.id, { organization_id: orgB.id })).error)
      assert.ok((await a.client.from('events').delete().eq('id', draft.id)).error)
      assert.equal(checked(await findEvent(anon, draft.id))[0].title, values.title)
    })

    await t.test('unlisted events are link-only even for signed-in discovery',async()=>{
      checked(await change(a.client,draft.id,{visibility:'unlisted'}))
      for(const client of [anon,b.client]){
        assert.deepEqual(checked(await findEvent(client,draft.id)),[])
        const detail=checked(await client.rpc('published_event',{p_id:draft.id}))
        assert.equal(detail[0].title,values.title)
        assert.equal(detail[0].organization_id,undefined)
      }
      checked(await change(a.client,draft.id,{visibility:'public'}))
    })

    await t.test('published edits persist and a stale revision cannot overwrite them', async () => {
      assert.ok((await change(a.client, draft.id, { status: 'draft' })).error)
      const updated = checked(await a.client.from('events').update({ title: 'Edited by owner' })
        .eq('id', draft.id).select('revision').single())
      assert.ok(updated.revision > draft.revision)
      assert.deepEqual(checked(await a.client.from('events').update({ title: 'Stale write' })
        .eq('id', draft.id).eq('revision', draft.revision).select('id')), [])
      assert.equal(checked(await findEvent(anon, draft.id))[0].title, 'Edited by owner')
    })

    await t.test('revocation removes staff write access and cancellation unpublishes permanently', async () => {
      checked(await a.client.from('organization_members').update({ role: 'member' })
        .eq('organization_id', orgA.id).eq('user_id', staff.id).select('user_id').single())
      blocked(await change(staff.client, draft.id, { status: 'canceled' }))
      assert.equal(checked(await change(a.client, draft.id, { status: 'canceled' }))[0].status, 'canceled')
      for (const client of [anon, b.client, reader.client, staff.client]) {
        assert.deepEqual(checked(await findEvent(client, draft.id)), [])
      }
      assert.equal(checked(await findEvent(a.client, draft.id))[0].status, 'canceled')
      assert.ok((await change(a.client, draft.id, { status: 'published' })).error)
      assert.ok((await change(a.client, draft.id, { title: 'Edit after cancellation' })).error)
    })
  } finally {
    fixtures.cleanup()
  }
})
