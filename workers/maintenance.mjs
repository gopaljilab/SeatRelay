// Server only. The signed client bypasses RLS. Never import into Vite.
import { createClient } from '@aws-amplifygen3/backend-client-js'

export function maintenanceClient(url, awsCredentialsProvider) {
  return createClient(url, {awsCredentialsProvider})
}

export async function maintain(client) {
  const {data,error} = await client.rpc('run_seat_maintenance')
  if (error || !Number.isInteger(data?.processed) || !Number.isInteger(data?.reminders)) {
    throw new Error('Maintenance unavailable')
  }
  return data
}

export function transactionalEmail(job, origin, sender) {
  const offer = job.kind === 'seat_offer'
  if (!offer && job.kind !== 'event_canceled') throw new Error('Unsupported message')
  if (offer && !(Date.parse(job.expires_at)>Date.now())) throw new Error('Expired offer')
  const link = new URL(offer?'/attendee/offers':'/attendee/events',origin)
  if (link.protocol!=='https:' || link.username || link.password) throw new Error('Invalid app origin')
  if (offer) link.searchParams.set('event',job.event_id)
  const title = job.title.replace(/[\r\n]+/g,' ')
  const subject = offer ? 'Seat offer for '+title : 'Event canceled: '+title
  const text = offer ? 'Review your seat offer before '+new Date(job.expires_at).toISOString() : 'The organizer canceled this event.'
  return {
    FromEmailAddress:sender,Destination:{ToAddresses:[job.email]},
    Content:{Simple:{Subject:{Data:subject,Charset:'UTF-8'},Body:{Text:{Data:text+'\n'+link,Charset:'UTF-8'}}}},
    EmailTags:[{Name:'job',Value:job.id}],
  }
}

// Inject an SES v2 transport only after sender verification and deployment approval.
export async function drainTransactional(client, send, origin, sender) {
  let accepted=0
  for(let i=0;i<10;i++){
    const {data:job,error}=await client.rpc('claim_transactional_message')
    if(error) throw new Error('Mail claim failed')
    if(!job) break
    let sent=false
    try {
      const receipt=await send(transactionalEmail(job,origin,sender))
      sent=Boolean(receipt?.MessageId)
    } catch { sent=false }
    const result=await client.rpc('finish_transactional_message',{p_id:job.id,p_lease:job.claim_token,p_sent:sent})
    if(result.error || !result.data) throw new Error('Mail lease lost')
    if(!sent) throw new Error('Delivery deferred')
    accepted++
  }
  return accepted
}
