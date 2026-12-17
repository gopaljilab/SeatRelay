import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import test from 'node:test'
import { amplifyLocal } from '../../scripts/local-amplify.mjs'
import { createFixtures } from './local-fixtures.mjs'

const run = promisify(execFile)
const checked = ({ data, error }) => {
  assert.equal(error, null)
  return data
}
const denied = async (request) => assert.ok((await request).error)
const action = async (client, eventId, name, offerId) => checked(await client.rpc('seat_action', {
  p_event_id: eventId, p_action: name, ...(offerId ? { p_offer_id: offerId } : {}),
}))
const offersFor = async (client, eventId) => checked(await client.from('seat_offers')
  .select('id,status,waitlist_entry_id,created_at,expires_at').eq('event_id', eventId).order('waitlist_entry_id'))
const queueFor = async (client, eventId) => checked(await client.from('waitlist_entries')
  .select('id,status,registration_id').eq('event_id', eventId).order('id'))
const registrationsFor = async (client, eventId) => checked(await client.from('event_registrations')
  .select('id,status,attendee_id').eq('event_id', eventId))
const reserved = async (client, eventId) => {
  const [registrations, offers] = await Promise.all([registrationsFor(client, eventId), offersFor(client, eventId)])
  return registrations.filter(({ status }) => status === 'confirmed').length
    + offers.filter(({ status }) => status === 'active').length
}

function eventFixture(organizationId, capacity) {
  const later = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString()
  return {
    organization_id: organizationId, title: 'Seat allocation test',
    description: 'Disposable local concurrency fixture.', city: 'Bengaluru',
    venue: 'Test venue', timezone: 'Asia/Kolkata', category: 'meetup', capacity,
    registration_closes_at: later(30), confirmation_deadline: later(60), starts_at: later(90),
  }
}

async function publishedEvent(client, organizationId, capacity) {
  const event = checked(await client.from('events').insert(eventFixture(organizationId, capacity)).select('id').single())
  checked(await client.from('events').update({ status: 'published' }).eq('id', event.id).select('id').single())
  return event.id
}

test('transactional seat allocation through the Gen 3 Data API', async (t) => {
  const fixtures = createFixtures()
  try {
    const organizer = fixtures.account('seat-owner')
    const outsider = fixtures.account('seat-foreign')
    const orgFixture = fixtures.organization(organizer, 'seat-races')
    const foreignFixture = fixtures.organization(outsider, 'seat-foreign')
    const owner = await fixtures.verifiedAccount(organizer)
    const otherOwner = await fixtures.verifiedAccount(outsider)
    for (const user of [owner, otherOwner]) {
      checked(await user.client.from('profiles').insert({ display_name: 'Seat test organizer' }))
    }
    const org = checked(await owner.client.from('organizations').insert(orgFixture).select('id').single())
    const otherOrg = checked(await otherOwner.client.from('organizations').insert(foreignFixture).select('id').single())
    const foreignEventId = await publishedEvent(otherOwner.client, otherOrg.id, 1)
    const people = []
    for (let n = 0; n < 6; n++) people.push(await fixtures.verifiedAccount(fixtures.account(`seat-attendee-${n}`)))
    const anon = fixtures.makeClient()
    const eventId = await publishedEvent(owner.client, org.id, 1)
    const manager = owner.client

    await t.test('mail claims retry safely and a cancellation suppresses the old offer', async () => {
      const event = await publishedEvent(manager, org.id, 1)
      const claim = () => amplifyLocal(['db', 'query', `select * from seatrelay_private.claim_event_mail('${event}')`])
      const snapshot = (client) => client.rpc('event_allocation_snapshot', { p_event_id: event })
      await action(people[4].client, event, 'register')
      await action(people[5].client, event, 'register')
      await action(people[4].client, event, 'cancel')
      assert.equal((await snapshot(otherOwner.client)).error?.code, '42501')
      const { capacity, offers, unreserved, recovered } = checked(await snapshot(manager))
      assert.deepEqual({ capacity, offers, unreserved, recovered }, { capacity: 1, offers: 1, unreserved: 0, recovered: 0 })

      const claimed = (await Promise.all([claim(), claim()])).flat()
      assert.equal(claimed.length, 1)
      const [offer] = claimed
      assert.equal(offer.kind, 'seat_offer')
      const [retry] = await amplifyLocal(['db', 'query',
        `select seatrelay_private.finish_event_mail('${offer.id}', '${offer.claim_token}', false)::int as completed`])
      assert.equal(Number(retry.completed), 1)
      assert.deepEqual(await claim(), [])

      checked(await manager.from('events').update({ status: 'canceled' }).eq('id', event))
      const [cancellation] = await claim()
      assert.equal(cancellation.email, offer.email)
      assert.equal(cancellation.kind, 'event_canceled')
      await amplifyLocal(['db', 'query', `update seatrelay_private.event_mail set available_at = now() where id = '${offer.id}'`])
      assert.deepEqual(await claim(), [])
    })

    await t.test('organizing and attending are separate for the same event', async () => {
      const roleEvent = await publishedEvent(manager, org.id, 1)
      const delegate = people[0]
      const roleForEvent = (client, id = roleEvent) => client.rpc('can_manage_event', { p_event_id: id })
      checked(await delegate.client.from('profiles').insert({ display_name: 'Organizer role fixture' }))
      checked(await manager.from('organization_members').insert({ organization_id: org.id, user_id: delegate.id, role: 'organizer' }))

      await denied(roleForEvent(anon))
      assert.equal(checked(await roleForEvent(manager)), true)
      assert.equal(checked(await roleForEvent(delegate.client)), true)
      assert.equal(checked(await roleForEvent(otherOwner.client)), false)
      assert.equal(await action(manager, roleEvent, 'register'), 'event_staff')
      assert.equal(await action(delegate.client, roleEvent, 'register'), 'event_staff')
      assert.deepEqual(await registrationsFor(manager, roleEvent), [])
      assert.deepEqual(await queueFor(manager, roleEvent), [])
      assert.equal(await action(manager, foreignEventId, 'register'), 'confirmed')

      const changeRole = (role) => manager.from('organization_members').update({ role })
        .eq('organization_id', org.id).eq('user_id', delegate.id).select('user_id').single()
      checked(await changeRole('member'))
      assert.equal(checked(await roleForEvent(delegate.client)), false)
      assert.equal(await action(delegate.client, roleEvent, 'register'), 'confirmed')
      checked(await changeRole('organizer'))
      assert.equal(await action(delegate.client, roleEvent, 'register'), 'confirmed')
      assert.equal(await action(delegate.client, roleEvent, 'cancel'), 'canceled')
      assert.equal(await reserved(manager, roleEvent), 0)
      checked(await changeRole('member'))
    })

    await t.test('last seat and simultaneous duplicate registrations are capacity safe', async () => {
      await Promise.all([...people, people[0], people[0]].map(({ client }) => action(client, eventId, 'register')))
      const registrations = await registrationsFor(manager, eventId)
      assert.equal(registrations.length, people.length)
      assert.equal(registrations.filter(({ status }) => status === 'confirmed').length, 1)
      assert.equal((await queueFor(manager, eventId)).length, 5)
      assert.equal(await reserved(manager, eventId), 1)
    })

    const firstRows = await registrationsFor(manager, eventId)
    const firstQueue = await queueFor(manager, eventId)
    const clientFor = (registrationId, rows = firstRows) => {
      const registration = rows.find(({ id }) => id === registrationId)
      return people.find(({ id }) => id === registration.attendee_id).client
    }
    const confirmed = firstRows.find(({ status }) => status === 'confirmed')
    const firstWaiting = clientFor(firstQueue[0].registration_id)
    const secondWaiting = clientFor(firstQueue[1].registration_id)

    await t.test('cancellation holds a seat for the FIFO head and sends one private notification', async () => {
      const result = await Promise.all([
        action(clientFor(confirmed.id), eventId, 'cancel'),
        action(clientFor(confirmed.id), eventId, 'cancel'),
      ])
      assert.deepEqual(result, ['canceled', 'canceled'])
      const offers = await offersFor(manager, eventId)
      assert.equal(offers.length, 1)
      assert.equal(offers[0].waitlist_entry_id, firstQueue[0].id)
      assert.equal(Date.parse(offers[0].expires_at) - Date.parse(offers[0].created_at), 15 * 60_000)
      assert.equal(checked(await firstWaiting.from('notifications').select('id').eq('event_id', eventId)).length, 1)
      assert.deepEqual(checked(await secondWaiting.from('notifications').select('id').eq('event_id', eventId)), [])
      const [waiting] = checked(await secondWaiting.rpc('my_seats', { p_event_id: eventId }))
      assert.equal(waiting.queue_position, 1)
      assert.equal(waiting.offer_id, null)
      assert.equal(await reserved(manager, eventId), 1)
    })

    await t.test('RLS, mutation grants, and command predicates reject cross-user actions', async () => {
      const [offer] = await offersFor(manager, eventId)
      await denied(anon.from('event_registrations').select('id'))
      await denied(anon.rpc('seat_action', { p_event_id: eventId, p_action: 'register' }))
      await denied(anon.rpc('my_seats', { p_event_id: eventId }))
      await denied(otherOwner.client.rpc('sweep_seat_offers'))
      assert.deepEqual(await registrationsFor(otherOwner.client, eventId), [])
      assert.deepEqual(await offersFor(otherOwner.client, eventId), [])
      assert.deepEqual(checked(await otherOwner.client.from('allocation_logs').select('id').eq('event_id', eventId)), [])
      assert.equal((await registrationsFor(firstWaiting, eventId)).length, 1)
      await denied(firstWaiting.from('event_registrations').insert({ event_id: eventId, attendee_id: otherOwner.id, status: 'confirmed' }))
      await denied(firstWaiting.from('seat_offers').update({ status: 'accepted' }).eq('id', offer.id))
      await denied(manager.from('waitlist_entries').delete().eq('event_id', eventId))
      assert.equal(await action(secondWaiting, eventId, 'accept_offer', offer.id), 'offer_unavailable')
      assert.equal(await action(firstWaiting, foreignEventId, 'accept_offer', offer.id), 'not_registered')
      assert.equal((await offersFor(manager, eventId))[0].status, 'active')
    })

    await t.test('the local worker and a late acceptance agree on expiry and advance FIFO once', async () => {
      const [offer] = await offersFor(manager, eventId)
      fixtures.expireOffer(orgFixture, offer.id)
      const [late] = await Promise.all([
        action(firstWaiting, eventId, 'accept_offer', offer.id),
        run(process.execPath, ['scripts/local-seat-worker.mjs', '--once']),
      ])
      assert.equal(late, 'expired')
      const offers = await offersFor(manager, eventId)
      assert.equal(offers.length, 2)
      assert.equal(offers[0].status, 'expired')
      assert.equal(offers[1].waitlist_entry_id, firstQueue[1].id)
      assert.equal(offers[1].status, 'active')
      const accepted = await Promise.all([
        action(secondWaiting, eventId, 'accept_offer', offers[1].id),
        action(secondWaiting, eventId, 'accept_offer', offers[1].id),
      ])
      assert.deepEqual(accepted, ['confirmed', 'confirmed'])
      assert.equal(await reserved(manager, eventId), 1)
      const log = checked(await manager.from('allocation_logs').select('id').eq('offer_id', offers[1].id).eq('action', 'offer_accepted'))
      assert.equal(log.length, 1)
    })

    await t.test('parallel releases, declines, capacity edits and event cancellation maintain the invariant', async () => {
      const secondEvent = await publishedEvent(manager, org.id, 2)
      await Promise.all(people.map(({ client }) => action(client, secondEvent, 'register')))
      const rows = await registrationsFor(manager, secondEvent)
      const queue = await queueFor(manager, secondEvent)
      const winners = rows.filter(({ status }) => status === 'confirmed')
      assert.equal(winners.length, 2)
      assert.equal(queue.length, 4)
      await Promise.all(winners.map(({ id }) => action(clientFor(id, rows), secondEvent, 'cancel')))
      let offers = await offersFor(manager, secondEvent)
      assert.deepEqual(offers.map(({ waitlist_entry_id }) => waitlist_entry_id), queue.slice(0, 2).map(({ id }) => id))
      await denied(manager.from('events').update({ capacity: 1 }).eq('id', secondEvent))
      assert.equal(await action(clientFor(queue[0].registration_id, rows), secondEvent, 'decline_offer', offers[0].id), 'canceled')
      offers = await offersFor(manager, secondEvent)
      assert.equal(offers[2].waitlist_entry_id, queue[2].id)
      assert.equal(await reserved(manager, secondEvent), 2)
      checked(await manager.from('events').update({ capacity: 3 }).eq('id', secondEvent))
      offers = await offersFor(manager, secondEvent)
      assert.equal(offers[3].waitlist_entry_id, queue[3].id)
      assert.equal(await reserved(manager, secondEvent), 3)
      checked(await manager.from('events').update({ status: 'canceled' }).eq('id', secondEvent))
      assert.equal(await reserved(manager, secondEvent), 0)
      assert.ok((await registrationsFor(manager, secondEvent)).every(({ status }) => status === 'canceled'))
      assert.equal(await action(clientFor(queue[3].registration_id, rows), secondEvent, 'accept_offer', offers[3].id), 'event_unavailable')
    })

    await t.test('offer deadlines are capped and the worker advances an idle queue', async () => {
      const values = eventFixture(org.id, 1)
      values.registration_closes_at = new Date(Date.now() + 180_000).toISOString()
      values.confirmation_deadline = new Date(Date.now() + 300_000).toISOString()
      const event = checked(await manager.from('events').insert(values).select('id').single())
      checked(await manager.from('events').update({ status: 'published' }).eq('id', event.id))
      assert.equal(await action(people[0].client, event.id, 'register'), 'confirmed')
      assert.equal(await action(people[1].client, event.id, 'register'), 'waitlisted')
      assert.equal(await action(people[2].client, event.id, 'register'), 'waitlisted')
      await action(people[0].client, event.id, 'cancel')
      const [offer] = await offersFor(manager, event.id)
      assert.equal(Date.parse(offer.expires_at), Date.parse(values.confirmation_deadline))
      fixtures.expireOffer(orgFixture, offer.id)
      await run(process.execPath, ['scripts/local-seat-worker.mjs', '--once'])
      const [expired, promoted] = await offersFor(manager, event.id)
      assert.equal(expired.status, 'expired')
      assert.equal(promoted.status, 'active')
      const [seat] = checked(await people[2].client.rpc('my_seats', { p_event_id: event.id }))
      assert.equal(seat.offer_id, promoted.id)
    })

    await t.test('a registration burst with repeats and a concurrent capacity edit stays within capacity', async (burst) => {
      const event = await publishedEvent(manager, org.id, 3)
      const calls = Array.from({ length: 4 }, () => people.map(async ({ client }) => {
        const started = performance.now()
        await action(client, event, 'register')
        return performance.now() - started
      })).flat()
      const [durations, edit] = await Promise.all([
        Promise.all(calls), manager.from('events').update({ capacity: 2 }).eq('id', event).select('capacity').single(),
      ])
      const { capacity } = checked(await manager.from('events').select('capacity').eq('id', event).single())
      if (edit.error) assert.equal(edit.error.code, '23514')
      else assert.equal(edit.data.capacity, 2)
      const rows = await registrationsFor(manager, event)
      assert.equal(rows.length, people.length)
      assert.equal(new Set(rows.map(({ attendee_id }) => attendee_id)).size, people.length)
      assert.equal(rows.filter(({ status }) => status === 'confirmed').length, capacity)
      assert.equal((await queueFor(manager, event)).length, people.length - capacity)
      assert.equal(await reserved(manager, event), capacity)
      const samples = durations.sort((a, b) => a - b)
      burst.diagnostic(`${samples.length} loopback writes under contention, p95 ${Math.round(samples[Math.ceil(samples.length * .95) - 1])} ms`)
    })
  } finally {
    fixtures.cleanup()
  }
})
