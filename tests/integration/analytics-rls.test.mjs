import assert from 'node:assert/strict'
import test from 'node:test'
import { createFixtures } from './local-fixtures.mjs'

function checked({ data, error }) {
  assert.equal(error, null)
  return data
}

const report = (client, p_organization_id) => client.rpc('organizer_analytics', { p_organization_id })
const action = async (client, event, p_action, offer) => checked(await client.rpc('seat_action', {
  p_event_id: event, p_action, ...(offer ? { p_offer_id: offer } : {}),
}))

async function respond(client, event, operation) {
  const [seat] = checked(await client.rpc('my_seats', { p_event_id: event }))
  assert.ok(seat.offer_id)
  return action(client, event, operation, seat.offer_id)
}

async function createEvent(client, organization, title, { capacity = 1, days = 1, publish = true } = {}) {
  const time = (hoursBefore) => new Date(Date.now() + (24 * days - hoursBefore) * 3_600_000).toISOString()
  const event = checked(await client.from('events').insert({
    organization_id: organization, title, description: 'Disposable analytics fixture.', category: 'workshop',
    city: 'Bengaluru', venue: 'Test venue', timezone: 'Asia/Kolkata', capacity,
    starts_at: time(0), registration_closes_at: time(2), confirmation_deadline: time(1),
  }).select('id').single())
  if (publish) checked(await client.from('events').update({ status: 'published' }).eq('id', event.id))
  return event.id
}

test('Gen 3 organizer analytics respects tenant scope and calculates a consistent report', async (t) => {
  const fixtures = createFixtures()
  try {
    const ownerAccount = fixtures.account('analytics-owner')
    const organizerAccount = fixtures.account('analytics-organizer')
    const memberAccount = fixtures.account('analytics-member')
    const visitorAccount = fixtures.account('analytics-attendee')
    const outsideAccount = fixtures.account('analytics-outside')
    const organization = fixtures.organization(ownerAccount, 'analytics-team')
    const foreign = fixtures.organization(outsideAccount, 'analytics-foreign-team')
    const owner = await fixtures.verifiedAccount(ownerAccount)
    const organizer = await fixtures.verifiedAccount(organizerAccount)
    const member = await fixtures.verifiedAccount(memberAccount)
    const attendee = await fixtures.verifiedAccount(visitorAccount)
    const outside = await fixtures.verifiedAccount(outsideAccount)
    for (const actor of [owner, organizer, member, attendee, outside]) {
      checked(await actor.client.from('profiles').insert({ display_name: 'Analytics fixture' }))
    }
    const org = checked(await owner.client.from('organizations').insert(organization).select('id').single()).id
    const foreignOrg = checked(await outside.client.from('organizations').insert(foreign).select('id').single()).id
    checked(await owner.client.from('organization_members').insert([
      { organization_id: org, user_id: organizer.id, role: 'organizer' },
      { organization_id: org, user_id: member.id, role: 'member' },
    ]))

    const recovered = await createEvent(owner.client, org, 'Recovered seat event')
    const open = await createEvent(owner.client, org, 'Open capacity event', { capacity: 3, days: 2 })
    const held = await createEvent(owner.client, org, 'Held seat event', { days: 3 })
    await createEvent(owner.client, org, 'Outside report window', { days: 120 })
    await createEvent(owner.client, org, 'Private draft', { publish: false })
    const canceled = await createEvent(owner.client, org, 'Canceled report event')
    await createEvent(outside.client, foreignOrg, 'Foreign report event')

    assert.equal(await action(attendee.client, recovered, 'register'), 'confirmed')
    for (const actor of [member, outside]) assert.equal(await action(actor.client, recovered, 'register'), 'waitlisted')
    assert.equal(await action(attendee.client, recovered, 'cancel'), 'canceled')
    assert.equal(await respond(member.client, recovered, 'decline_offer'), 'canceled')
    assert.equal(await respond(outside.client, recovered, 'accept_offer'), 'confirmed')
    const [ticket] = checked(await outside.client.rpc('my_tickets'))
    const code = checked(await outside.client.rpc('my_ticket_code', { p_ticket_id: ticket.ticket_id }))
    assert.equal(checked(await owner.client.rpc('record_check_in', { p_event_id: recovered, p_code: code })).outcome, 'checked_in')
    assert.equal(checked(await owner.client.rpc('record_check_in', { p_event_id: recovered, p_code: code })).outcome, 'already_checked_in')

    assert.equal(await action(attendee.client, open, 'register'), 'confirmed')
    assert.equal(await action(attendee.client, held, 'register'), 'confirmed')
    assert.equal(await action(member.client, held, 'register'), 'waitlisted')
    assert.equal(await action(attendee.client, held, 'cancel'), 'canceled')
    assert.equal(await action(attendee.client, canceled, 'register'), 'confirmed')
    const canceledTicket = checked(await attendee.client.rpc('my_tickets')).find(({ event_id }) => event_id === canceled)
    const canceledCode = checked(await attendee.client.rpc('my_ticket_code', { p_ticket_id: canceledTicket.ticket_id }))
    assert.equal(checked(await owner.client.rpc('record_check_in', { p_event_id: canceled, p_code: canceledCode })).outcome, 'checked_in')
    checked(await owner.client.from('events').update({ status: 'canceled' }).eq('id', canceled))

    await t.test('totals distinguish seats, check-ins, lifetime queue conversion, and active holds', async () => {
      const actual = checked(await report(owner.client, org))
      assert.deepEqual(actual.totals, {
        events: 3, registrations: 6, confirmed: 2, waiting: 1, active_offers: 1, available: 2,
        checked_in: 1, joined: 3, offered: 3, recovered: 1, recovered_check_ins: 1,
        settled_events: 0, settled_capacity: 0, settled_check_ins: 0,
        history_events: 0, history_confirmed: 0, history_check_ins: 0,
        upcoming_events: 3, upcoming_capacity: 5, upcoming_confirmed: 2, upcoming_check_ins: 1,
      })
      assert.deepEqual(actual.upcoming.map(({ id }) => id), [recovered, open, held])
      assert.deepEqual(actual.recent, [])
      assert.deepEqual(Object.keys(actual.upcoming[0]).sort(), ['capacity', 'checked_in', 'confirmed', 'id', 'starts_at', 'timezone', 'title'])
    })

    await t.test('recorded occupancy and historical attendance use their own denominators', async () => {
      fixtures.agePublishedEvents(organization, [recovered, open])
      const { totals, upcoming, recent } = checked(await report(organizer.client, org))
      assert.equal(totals.settled_events, 2)
      assert.equal(totals.settled_check_ins, 1)
      assert.equal(totals.settled_capacity, 4)
      assert.equal(totals.history_events, 1)
      assert.equal(totals.history_check_ins, 1)
      assert.equal(totals.history_confirmed, 1)
      assert.equal(totals.upcoming_events, 1)
      assert.equal(totals.upcoming_confirmed, 0)
      assert.equal(totals.available, 0)
      assert.deepEqual(upcoming.map(({ id }) => id), [held])
      assert.deepEqual(new Set(recent.map(({ id }) => id)), new Set([recovered, open]))
    })

    await t.test('only owners and delegated organizers can report, and revocation takes effect immediately', async () => {
      const anon = await report(fixtures.makeClient(), org)
      assert.equal(anon.error?.code, '42501')
      for (const actor of [member, attendee, outside]) {
        assert.equal((await report(actor.client, org)).error?.code, '42501')
      }
      assert.equal((await report(owner.client, foreignOrg)).error?.code, '42501')
      assert.equal((await report(owner.client, null)).error?.code, '42501')
      assert.equal((await report(owner.client, '23afd620-4a12-4258-9a20-68a889edf209')).error?.code, '42501')
      assert.equal(checked(await report(outside.client, foreignOrg)).totals.events, 1)
      assert.equal(checked(await report(organizer.client, org)).totals.events, 3)
      checked(await owner.client.from('organization_members').update({ role: 'member' })
        .eq('organization_id', org).eq('user_id', organizer.id).select('user_id').single())
      assert.equal((await report(organizer.client, org)).error?.code, '42501')
      assert.equal(checked(await report(owner.client, org)).totals.events, 3)
    })
  } finally {
    fixtures.cleanup()
  }
})
