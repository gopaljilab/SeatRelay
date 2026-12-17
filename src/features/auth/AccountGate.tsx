import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PageState } from '../../components/ui'
import { backend } from '../../lib/amplify'
import { accountDestination, useAuthSession, type AccountUser } from './session'

export function AccountGate({ children }: { children: (user: AccountUser) => ReactNode }) {
  const { data, error, isPending } = useAuthSession()
  const { pathname, search } = useLocation()
  const auth = backend?.auth
  if (!auth) {
    return <PageState kind="error" title="Account services are unavailable">Start SeatRelay with the Amplify backend to access your account.</PageState>
  }
  if (isPending) return <PageState kind="loading" title="Checking your session…" />
  if (error && (error.status === 0 || (error.status ?? 0) >= 500)) {
    return (
      <PageState
        kind="error"
        title="Couldn’t check your session"
        action={<button type="button" className="button button-outline" onClick={() => void auth.refetch()}>Try again</button>}
      />
    )
  }
  if (!data?.user) {
    return <Navigate replace to={`/sign-in?next=${encodeURIComponent(accountDestination(pathname + search))}`} />
  }

  return children(data.user)
}
