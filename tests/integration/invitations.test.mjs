import test from 'node:test'
import assert from 'node:assert/strict'
import {createFixtures} from './local-fixtures.mjs'

test('only owners invite and only the verified recipient can accept once',async()=>{
 const f=createFixtures()
 const accounts=['host','guest','other'].map(x=>f.account(x))
 const org=f.organization(accounts[0],'invite')
 try {
   const clients=[]
   for(const a of accounts){
     const {client}=await f.verifiedAccount(a)
     assert.equal((await client.from('profiles').insert({display_name:a.name})).error,null)
     clients.push(client)
   }
   const [host,guest,other]=clients
   const {data,error}=await host.from('organizations').insert(org).select().single()
   assert.equal(error,null)
   const input={p_org:data.id,p_email:accounts[1].email,p_role:'organizer'}
   assert.ok((await other.rpc('invite_teammate',input)).error)
   const invite=await host.rpc('invite_teammate',input)
   assert.equal(invite.error,null)
   assert.ok((await host.rpc('invite_teammate',input)).error)
   assert.deepEqual((await other.rpc('team_invitations')).data,[])
   assert.equal((await guest.rpc('team_invitations')).data[0].invite_id,invite.data)
   const resolve=c=>c.rpc('resolve_invitation',{p_invite:invite.data,p_accept:true})
   assert.equal((await resolve(other)).data,false)
   assert.equal((await resolve(guest)).data,true)
   assert.equal((await resolve(guest)).data,false)
   assert.equal((await guest.from('organization_members').select().single()).data.role,'organizer')
 } finally { f.cleanup() }
})
