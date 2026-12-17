import { AlertCircle, Armchair, Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useThemePreference } from './theme'

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="SeatRelay home">
      <span className="brand-mark"><Armchair size={17} strokeWidth={2.4} aria-hidden="true" /></span>
      Seat<span>Relay</span>
    </Link>
  )
}

export function ThemeToggle() {
  const { resolved, setThemePreference: updateTheme } = useThemePreference()

  return (
    <button
      className="icon-button"
      type="button"
      aria-label={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => updateTheme(resolved === 'dark' ? 'light' : 'dark')}
    >
      {resolved === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  )
}

export function PageState({
  kind,
  title,
  children,
  action,
}: {
  kind: 'empty' | 'loading' | 'error'
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  if (kind === 'loading') {
    return (
      <section className="state-panel" role="status">
        <p>{title}</p>
        <div className="skeletons" aria-hidden="true"><i /><i /><i /></div>
      </section>
    )
  }

  return (
    <section className="state-panel" role={kind === 'error' ? 'alert' : undefined}>
      <span className="feature-icon">
        {kind === 'error' ? <AlertCircle size={21} aria-hidden="true" /> : <Armchair size={21} aria-hidden="true" />}
      </span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </section>
  )
}
