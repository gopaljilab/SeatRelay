import { setTimeout } from 'node:timers/promises'
import { amplifyLocal, loopbackUrl } from './local-amplify.mjs'

const controller = new AbortController()
class NonLocalStackError extends Error {}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => controller.abort())
}

async function sweep() {
  const rows = await amplifyLocal(['db', 'query',
    'select seatrelay_private.sweep_seat_offers() as events_processed,seatrelay_private.remind_attendees() as reminders'], controller.signal)
  const processed = Number(rows[0]?.events_processed)
  if (!Number.isInteger(processed)) throw new Error('Seat offer sweep returned an unexpected result.')
  if (processed) console.info(`Reconciled seat offers for ${processed} event(s).`)
  return processed
}

async function requireLoopbackStack() {
  const { data } = await amplifyLocal(['status'], controller.signal)
  if (!data?.endpoint) throw new Error('The local gateway is unavailable.')
  if (data.publishable_key !== 'hpk_v1.local' || !loopbackUrl(data.endpoint)) {
    throw new NonLocalStackError('The seat worker requires the Amplify Gen 3 loopback stack.')
  }
}

async function main() {
  if (process.argv.includes('--once')) {
    await requireLoopbackStack()
    console.info(`Seat offer sweep processed ${await sweep()} event(s).`)
    return
  }

  console.info('Local seat offer worker started. Checking every 5 seconds.')
  let failed = false
  let verified = false
  while (!controller.signal.aborted) {
    try {
      if (!verified) {
        await requireLoopbackStack()
        verified = true
      }
      await sweep()
      if (failed) console.info('Seat offer checks resumed.')
      failed = false
    } catch (error) {
      if (controller.signal.aborted) break
      if (error instanceof NonLocalStackError) throw error
      verified = false
      if (!failed) console.error('Seat offer checks paused while the local database is unavailable. Retrying.')
      failed = true
    }
    if (!controller.signal.aborted) {
      await setTimeout(5_000, undefined, { signal: controller.signal }).catch((error) => {
        if (!controller.signal.aborted) throw error
      })
    }
  }
}

try {
  await main()
} catch (error) {
  if (!controller.signal.aborted) {
    console.error(error instanceof NonLocalStackError
      ? error.message : 'Could not run the local seat worker. Check Amplify local status and apply migrations.')
    process.exitCode = 1
  }
}
