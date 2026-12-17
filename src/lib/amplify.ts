import { createClient } from '@aws-amplifygen3/backend-client-js'
import type { Database } from './database.types'

const backendUrl = import.meta.env.AMPLIFY_BACKEND_URL
const publishableKey = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY

export const backend = backendUrl && publishableKey
  ? createClient<Database>(backendUrl, publishableKey, { auth: { sessionStore: 'sessionStorage' } })
  : null

export function requireBackend() {
  if (!backend) throw new Error('SeatRelay’s backend is unavailable.')
  return backend
}
