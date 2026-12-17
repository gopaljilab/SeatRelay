import { setTimeout } from 'node:timers/promises'
import { amplifyLocal, loopbackUrl } from './local-amplify.mjs'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const controller = new AbortController()
const once = process.argv.includes('--once')
const target = process.argv.find((argument) => argument.startsWith('--event='))?.slice('--event='.length)
const frontend = loopbackUrl(process.env.SEATRELAY_LOCAL_APP_URL)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => controller.abort())

async function mailpitEndpoint() {
  const { data } = await amplifyLocal(['status'], controller.signal)
  const mailpit = loopbackUrl(data?.mail?.ui)
  if (data?.publishable_key !== 'hpk_v1.local' || !loopbackUrl(data.endpoint) || !mailpit) {
    throw new Error('The local Amplify gateway and Mailpit must be running.')
  }
  return new URL('/api/v1/send', mailpit)
}

async function deliver(message, endpoint) {
  const update = {confirmed:'Registration confirmed',waitlisted:'Joined waitlist',accepted:'Seat accepted',expired:'Waitlist place expired',reminder:'Event starts within 24 hours'}[message.kind]
  const invite = message.kind === 'invite'
  const isOffer = message.kind === 'seat_offer'
  const title = message.title.replace(/[\r\n]+/g, ' ')
  const link = new URL(invite ? '/organizer/settings' : isOffer ? '/attendee/offers' : '/attendee/events', frontend)
  if (isOffer) link.searchParams.set('event', message.event_id)
  const expires = isOffer && new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: message.timezone,
  }).format(new Date(message.expires_at))
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
    body: JSON.stringify({
      From: { Email: 'notifications@seatrelay.example.test', Name: 'SeatRelay' },
      To: [{ Email: message.email }],
      Subject: update ? `${update}: ${title}` : invite ? 'SeatRelay team invitation' : isOffer ? `Seat offer for ${title}` : `Event canceled: ${title}`,
      Text: update ? `${update} — ${title}. Review event details: ${link}` : invite ? `You have been invited to join ${title}. Sign in with this verified email before ${message.expires_at} to review the invitation. ${link}` : isOffer
        ? `A seat is available for ${title}. Accept by ${expires} (${message.timezone}).\n\nReview your offer: ${link}`
        : `${title} has been canceled by the organizer.\n\nReview your events: ${link}`,
      Headers: { 'Message-ID': `<${message.id}@seatrelay.example.test>` },
    }),
  })
  if (!response.ok) throw new Error('Mailpit did not accept the message.')
  await response.body?.cancel()
}

async function processMessages(endpoint) {
  const filter = target ? `'${target}'::uuid` : 'null::uuid'
  let delivered = 0
  let deferred = 0
  for (let count = 0; count < 20 && !controller.signal.aborted; count++) {
    let [message] = await amplifyLocal(['db', 'query', `select * from seatrelay_private.claim_event_mail(${filter})`], controller.signal)
    if (!message && !target) {
      ;[message] = await amplifyLocal(['db','query',`
        with candidate as (
          select id from seatrelay_private.team_invites
          where sent_at is null and retry_at<=now() and attempts<5 and expires_at>now()
          order by retry_at limit 1 for update skip locked
        )
        update seatrelay_private.team_invites i set lease=gen_random_uuid(),
          attempts=attempts+1,retry_at=now()+interval '2 minutes'
        from candidate c, public.organizations o where i.id=c.id and o.id=i.org
        returning i.id,i.email,i.lease as claim_token,i.expires_at,o.name as title,'invite' as kind
      `], controller.signal)
    }
    if (!message && !target) {
      ;[message] = await amplifyLocal(['db','query',`
        with candidate as (
          select m.id,n.kind,u.email,e.title from seatrelay_private.update_mail m
          join public.event_notices n on n.id=m.id join public.events e on e.id=n.event_id
          join public.profiles p on p.user_id=n.recipient_id and p.event_updates
          join auth."user" u on u.id=p.user_id and u."emailVerified"
          join public.event_registrations r on r.event_id=e.id and r.attendee_id=p.user_id
          where m.sent_at is null and m.retry_at<=now() and m.attempts<5
            and e.status='published' and e.starts_at>now()
            and r.status=case when n.kind in ('accepted','reminder') then 'confirmed' else n.kind end
            and (n.kind<>'waitlisted' or exists(select from public.waitlist_entries w where w.registration_id=r.id and w.status='waiting'))
          order by m.retry_at limit 1 for update of m skip locked
        )
        update seatrelay_private.update_mail m set lease=gen_random_uuid(),attempts=attempts+1,retry_at=now()+interval '2 minutes'
        from candidate c where m.id=c.id returning m.id,c.email,m.lease as claim_token,c.title,c.kind
      `],controller.signal)
    }
    if (!message) break
    if (!uuid.test(message.id) || !uuid.test(message.claim_token)) throw new Error('Invalid mail queue response.')
    let sent = false
    try {
      await deliver(message, endpoint)
      sent = true
    } catch {
      deferred++
    }
    const [completion] = await amplifyLocal(['db', 'query',
      !['seat_offer','event_canceled'].includes(message.kind)
        ? `update seatrelay_private.${message.kind==='invite'?'team_invites':'update_mail'} set lease=null,sent_at=case when ${sent} then now() end
           where id='${message.id}' and lease='${message.claim_token}' returning 1 as completed`
        : `select seatrelay_private.finish_event_mail('${message.id}', '${message.claim_token}', ${sent})::int as completed`], controller.signal)
    if (Number(completion?.completed) !== 1) throw new Error('The mail queue lease is no longer active.')
    if (sent) delivered++
  }
  return { delivered, deferred }
}

async function main() {
  if (!frontend || (target !== undefined && !uuid.test(target))) {
    throw new Error('Set SEATRELAY_LOCAL_APP_URL to the loopback frontend URL. --event requires an event UUID.')
  }
  do {
    let result
    try {
      result = await processMessages(await mailpitEndpoint())
    } catch (error) {
      if (once) throw error
      if (!controller.signal.aborted) console.error('Local event mail preview paused. Retrying.')
    }
    if (result && (once || result.delivered || result.deferred)) console.info(JSON.stringify(result))
    if (!once) await setTimeout(5_000, undefined, { signal: controller.signal })
  } while (!once && !controller.signal.aborted)
}

try {
  await main()
} catch {
  if (!controller.signal.aborted) {
    console.error('Could not run the local mail worker. Check the loopback frontend URL, event identifier, and Amplify status.')
    process.exitCode = 1
  }
}
