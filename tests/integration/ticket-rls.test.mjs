import assert from 'node:assert/strict'
import test from 'node:test'
import { createFixtures } from './local-fixtures.mjs'

function checked({ data, error }) {
  assert.equal(error, null)
  return data
}
const denied = async (request) => assert.ok((await request).error)
const scan = async (client, eventId, p_code) => checked(await client.rpc('record_check_in', { p_event_id: eventId, p_code }))
const myTickets = async (client) => checked(await client.rpc('my_tickets', {}))
const codeFor = async (client, p_ticket_id) => checked(await client.rpc('my_ticket_code', { p_ticket_id }))
const seats = (client, eventId, p_action, offer) => client.rpc('seat_action', {
  p_event_id: eventId, p_action, ...(offer ? { p_offer_id: offer } : {}),
})
const admissions = async (client, eventId) => checked(await client.from('check_ins')
  .select('id,ticket_id,checked_in_at').eq('event_id', eventId))

async function publish(client, organizationId, name) {
  const date = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString()
  const event = checked(await client.from('events').insert({
    organization_id: organizationId, title: name, description: 'Disposable QR security fixture.',
    category: 'meetup', city: 'Bengaluru', venue: 'Test venue', timezone: 'Asia/Kolkata',
    capacity: 1, registration_closes_at: date(1), confirmation_deadline: date(2), starts_at: date(3),
  }).select('id').single())
  checked(await client.from('events').update({ status: 'published' }).eq('id', event.id).select('id').single())
  return event.id
}

test('Gen 3 QR ticket authorization and replay protection', async (t) => {
  const fixtures = createFixtures()
  try {
    const ownerAccount = fixtures.account('qr-owner')
    const organizer = fixtures.account('qr-organizer')
    const member = fixtures.account('qr-member')
    const visitor = fixtures.account('qr-attendee')
    const foreignOwner = fixtures.account('qr-foreign')
    const organization = fixtures.organization(ownerAccount, 'qr-tenant')
    const foreign = fixtures.organization(foreignOwner, 'qr-foreign-tenant')
    const owner = await fixtures.verifiedAccount(ownerAccount)
    const staff = await fixtures.verifiedAccount(organizer)
    const teammate = await fixtures.verifiedAccount(member)
    const guest = await fixtures.verifiedAccount(visitor)
    const outside = await fixtures.verifiedAccount(foreignOwner)
    for (const actor of [owner, staff, teammate, outside]) {
      checked(await actor.client.from('profiles').insert({ display_name: 'Ticket test organizer' }))
    }
    const org = checked(await owner.client.from('organizations').insert(organization).select('id').single())
    const otherOrg = checked(await outside.client.from('organizations').insert(foreign).select('id').single())
    checked(await owner.client.from('organization_members').insert([
      { organization_id: org.id, user_id: staff.id, role: 'organizer' },
      { organization_id: org.id, user_id: teammate.id, role: 'member' },
    ]))
    const event = await publish(owner.client, org.id, 'Ticket security test')
    const otherEvent = await publish(outside.client, otherOrg.id, 'Another organization event')
    const anon = fixtures.makeClient()

    assert.equal(checked(await seats(guest.client, event, 'register')), 'confirmed')
    assert.equal(checked(await seats(teammate.client, event, 'register')), 'waitlisted')
    const [ticket] = await myTickets(guest.client)
    const code = await codeFor(guest.client, ticket.ticket_id)

    await t.test('only the confirmed attendee can retrieve their stable opaque QR code', async () => {
      assert.equal(ticket.ticket_status, 'ready')
      assert.match(code, /^SR5-[0-9a-f]{64}$/)
      assert.equal(await codeFor(guest.client, ticket.ticket_id), code)
      assert.equal(checked(await seats(guest.client, event, 'register')), 'confirmed')
      assert.equal((await myTickets(guest.client)).length, 1)
      assert.deepEqual(await myTickets(teammate.client), [])
      assert.equal(await codeFor(teammate.client, ticket.ticket_id), null)
      assert.equal(await codeFor(staff.client, ticket.ticket_id), null)
      assert.equal(await codeFor(outside.client, ticket.ticket_id), null)
      await denied(anon.rpc('my_ticket_code', { p_ticket_id: ticket.ticket_id }))
      await denied(staff.client.from('tickets').select('token_digest').eq('id', ticket.ticket_id))
      await denied(guest.client.from('tickets').delete().eq('id', ticket.ticket_id))
      await denied(owner.client.from('check_ins').insert({ ticket_id: ticket.ticket_id, event_id: event, checked_in_by: owner.id }))
    })

    await t.test('check-in is scoped to organizers, the selected event, and valid QR credentials', async () => {
      await denied(anon.rpc('record_check_in', { p_event_id: event, p_code: code }))
      for (const actor of [guest, teammate, outside]) {
        assert.deepEqual(await scan(actor.client, event, code), { outcome: 'forbidden' })
      }
      assert.deepEqual(await scan(outside.client, otherEvent, code), { outcome: 'invalid_ticket' })
      const altered = code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a')
      assert.deepEqual(await scan(staff.client, event, altered), { outcome: 'invalid_ticket' })
      assert.deepEqual(await scan(staff.client, event, 'not a ticket'), { outcome: 'invalid_ticket' })
      assert.deepEqual(await admissions(owner.client, event), [])
    })

    await t.test('parallel organizer scans create one admission and return the original receipt on replay', async () => {
      const scans = await Promise.all([
        scan(staff.client, event, code), scan(owner.client, event, code), scan(owner.client, event, code),
      ])
      assert.equal(scans.filter(({ outcome }) => outcome === 'checked_in').length, 1)
      assert.equal(scans.filter(({ outcome }) => outcome === 'already_checked_in').length, 2)
      assert.equal(new Set(scans.map(({ checked_in_at }) => checked_in_at)).size, 1)
      assert.equal(scans[0].attendee_name, visitor.name)
      const rows = await admissions(staff.client, event)
      assert.equal(rows.length, 1)
      assert.equal(Date.parse(rows[0].checked_in_at), Date.parse(scans[0].checked_in_at))
      assert.equal((await admissions(guest.client, event)).length, 1)
      assert.deepEqual(await admissions(outside.client, event), [])
      assert.equal((await myTickets(guest.client))[0].ticket_status, 'checked_in')
      assert.equal(await codeFor(guest.client, ticket.ticket_id), null)
      await denied(seats(guest.client, event, 'cancel'))
      assert.deepEqual(await scan(owner.client, event, code), { ...scans[0], outcome: 'already_checked_in' })
    })

    await t.test('cancellation revokes the old ticket and an accepted offer issues a new one', async () => {
      const offerEvent = await publish(owner.client, org.id, 'Offer ticket test')
      assert.equal(checked(await seats(guest.client, offerEvent, 'register')), 'confirmed')
      assert.equal(checked(await seats(teammate.client, offerEvent, 'register')), 'waitlisted')
      const old = (await myTickets(guest.client)).find(({ event_id }) => event_id === offerEvent)
      const oldCode = await codeFor(guest.client, old.ticket_id)
      assert.equal(checked(await seats(guest.client, offerEvent, 'cancel')), 'canceled')
      assert.equal(await codeFor(guest.client, old.ticket_id), null)
      assert.deepEqual(await scan(staff.client, offerEvent, oldCode), { outcome: 'revoked_ticket' })

      const [offer] = checked(await teammate.client.rpc('my_seats', { p_event_id: offerEvent }))
      assert.ok(offer.offer_id)
      assert.equal(checked(await seats(teammate.client, offerEvent, 'accept_offer', offer.offer_id)), 'confirmed')
      const [newTicket] = await myTickets(teammate.client)
      const newCode = await codeFor(teammate.client, newTicket.ticket_id)
      assert.equal(newTicket.event_id, offerEvent)
      assert.notEqual(newCode, oldCode)
      assert.equal((await scan(staff.client, offerEvent, newCode)).outcome, 'checked_in')
      assert.deepEqual(await scan(staff.client, offerEvent, oldCode), { outcome: 'revoked_ticket' })
    })

    await t.test('check-in and cancellation take the same event lock', async () => {
      const raceEvent = await publish(owner.client, org.id, 'Check-in cancellation race')
      assert.equal(checked(await seats(guest.client, raceEvent, 'register')), 'confirmed')
      const raceTicket = (await myTickets(guest.client)).find(({ event_id }) => event_id === raceEvent)
      const raceCode = await codeFor(guest.client, raceTicket.ticket_id)
      const [receipt, cancellation] = await Promise.all([
        scan(staff.client, raceEvent, raceCode), seats(guest.client, raceEvent, 'cancel'),
      ])
      if (receipt.outcome === 'checked_in') {
        assert.ok(cancellation.error)
        assert.equal((await admissions(owner.client, raceEvent)).length, 1)
      } else {
        assert.equal(receipt.outcome, 'revoked_ticket')
        assert.equal(checked(cancellation), 'canceled')
        assert.deepEqual(await admissions(owner.client, raceEvent), [])
      }
    })

    await t.test('role revocation denies check-in and event cancellation preserves prior admissions', async () => {
      checked(await owner.client.from('organization_members').update({ role: 'member' })
        .eq('organization_id', org.id).eq('user_id', staff.id).select('user_id').single())
      assert.deepEqual(await scan(staff.client, event, code), { outcome: 'forbidden' })
      checked(await owner.client.from('events').update({ status: 'canceled' }).eq('id', event).select('id').single())
      assert.deepEqual(await scan(owner.client, event, code), { outcome: 'event_unavailable' })
      assert.equal((await admissions(owner.client, event)).length, 1)
      assert.equal((await myTickets(guest.client)).find(({ event_id }) => event_id === event).ticket_status, 'checked_in')
    })
  } finally {
    fixtures.cleanup()
  }
})
