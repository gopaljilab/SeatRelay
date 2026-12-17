import test from 'node:test'
import assert from 'node:assert/strict'
import {createFixtures} from './local-fixtures.mjs'
import {maintenanceClient,drainTransactional,transactionalEmail} from '../../workers/maintenance.mjs'

test('maintenance and mail RPCs deny both anonymous and signed-in browsers', async()=>{
  const f=createFixtures()
  try {
    const {client}=await f.verifiedAccount(f.account('worker-guard'))
    for(const browser of [f.makeClient(),client]){
      for(const name of ['run_seat_maintenance','claim_transactional_message']){
        assert.equal((await browser.rpc(name)).error?.code,'42501')
      }
      assert.equal((await browser.rpc('finish_transactional_message',{p_id:crypto.randomUUID(),p_lease:crypto.randomUUID(),p_sent:true})).error?.code,'42501')
    }
    const signed=maintenanceClient(f.api.origin,async()=>({accessKeyId:'local',secretAccessKey:'local'}))
    const result=await signed.rpc('finish_transactional_message',{p_id:crypto.randomUUID(),p_lease:crypto.randomUUID(),p_sent:true})
    assert.equal(result.error,null)
    assert.equal(result.data,false)
  } finally {f.cleanup()}
})

test('SES request adapter rejects stale jobs and acknowledges only provider acceptance',async()=>{
 const job={id:crypto.randomUUID(),event_id:crypto.randomUUID(),kind:'seat_offer',title:'Test',email:'test@example.test',expires_at:new Date(Date.now()+60000).toISOString(),claim_token:crypto.randomUUID()}
 const origin='https://seatrelay.example.test'
 const sender='sender@example.test'
 assert.throws(()=>transactionalEmail({...job,expires_at:'2000-01-01'},origin,sender))
 for(const success of [true,false]){
   let done=false
   const client={rpc:async(name,args)=>{
     if(name==='claim_transactional_message') return {data:done?null:job}
     assert.equal(args.p_sent,success)
     assert.equal(args.p_lease,job.claim_token)
     done=true
     return {data:true}
   }}
   const run=drainTransactional(client,async input=>{
     assert.ok(input.Content.Simple.Body.Text.Data.includes(job.event_id))
     return success?{MessageId:'local'}:{}
   },origin,sender)
   if(success) assert.equal(await run,1)
   else await assert.rejects(run,/deferred/)
   assert.ok(done)
 }
})
