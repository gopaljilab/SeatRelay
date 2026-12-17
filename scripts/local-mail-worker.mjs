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
  const isOffer = message.kind === 'seat_offer'
  const title = message.title.replace(/[\r\n]+/g, ' ')
  const link = new URL(isOffer ? '/attendee/offers' : '/attendee/events', frontend)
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
      Subject: isOffer ? `Seat offer for ${title}` : `Event canceled: ${title}`,
      Text: isOffer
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
    const [message] = await amplifyLocal(['db', 'query', `select * from seatrelay_private.claim_event_mail(${filter})`], controller.signal)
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
      `select seatrelay_private.finish_event_mail('${message.id}', '${message.claim_token}', ${sent})::int as completed`], controller.signal)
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
