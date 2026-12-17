import {setTimeout as wait} from 'node:timers/promises'
import {maintenanceClient,maintain} from '../workers/maintenance.mjs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createFixtures,assertLoopback} from '../tests/integration/local-fixtures.mjs'

assertLoopback(process.env.SEATRELAY_LOCAL_APP_URL)
const fixtures=createFixtures()
const owner=fixtures.account('notice-host')
const guest=fixtures.account('notice-guest')
const team=fixtures.organization(owner,'notice-test')
function data(result) {
  assert.equal(result.error,null)
  return result.data
}
function deliver() {
  execFileSync(process.execPath,['scripts/local-mail-worker.mjs','--once'],{timeout:60000})
}
async function count(subject){
  const search=new URL('/api/v1/search',fixtures.mail)
  search.searchParams.set('query','to:'+guest.email)
  const {messages}=await (await fetch(search)).json()
  return messages.filter(row=>row.Subject===subject).length
}
try {
  const host=await fixtures.verifiedAccount(owner)
  const attendee=await fixtures.verifiedAccount(guest)
  for(const account of [host,attendee]){
    data(await account.client.from('profiles').insert({display_name:'Test account'}))
  }
  const {id}=data(await host.client.from('organizations').insert(team).select().single())
  const invite=data(await host.client.rpc('invite_teammate',{p_org:id,p_email:guest.email,p_role:'member'}))
  deliver()
  assert.equal(await count('SeatRelay team invitation'),1)
  assert.equal(data(await attendee.client.rpc('resolve_invitation',{p_invite:invite,p_accept:true})),true)
  data(await attendee.client.from('profiles').update({event_updates:true}).eq('user_id',attendee.id).select().single())
  const later=h=>new Date(Date.now()+h*3600000).toISOString()
  const event=data(await host.client.from('events').insert({
    organization_id:id,title:team.slug,description:'Local notices',venue:'Room A',city:'Bengaluru',timezone:'Asia/Kolkata',
    category:'meetup',capacity:1,starts_at:later(24+10/3600),registration_closes_at:later(2),confirmation_deadline:later(3),visibility:'unlisted',
  }).select().single())
  data(await host.client.from('events').update({status:'published'}).eq('id',event.id).select().single())
  assert.equal(data(await attendee.client.rpc('seat_action',{p_event_id:event.id,p_action:'register'})),'confirmed')
  assert.deepEqual(data(await host.client.from('event_notices').select().eq('event_id',event.id)),[])
  const signed=maintenanceClient(fixtures.api.origin,async()=>({accessKeyId:'local',secretAccessKey:'local'}))
  await wait(Math.max(0,Date.parse(event.starts_at)-86400000-Date.now()+500))
  await maintain(signed)
  await maintain(signed)
  deliver()
  assert.equal(await count('Event starts within 24 hours: '+team.slug),1)
  assert.equal(await count('SeatRelay team invitation'),1)
  assert.equal(await count('Registration confirmed: '+team.slug),1)
  console.log('Verified invitation, acceptance, unlisted registration, inbox privacy, reminder deduplication and confirmation mail.')
} finally { fixtures.cleanup() }
