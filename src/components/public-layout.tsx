import { ArrowRight, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { useAuthSession } from '../features/auth/session'
import { Brand, ThemeToggle } from './ui'

const productLinks = [
  ['Product', '/#product'],
  ['How it works', '/#how-it-works'],
  ['For organizers', '/#organizers'],
  ['Discover events', '/events'],
] as const

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const navigation = useRef<HTMLElement>(null)
  const menuToggle = useRef<HTMLButtonElement>(null)
  const { data } = useAuthSession()
  const signedIn = Boolean(data?.user)
  const { pathname, hash } = useLocation()
  const browsingEvents = pathname === '/events' || pathname.startsWith('/events/')
  const isAuthRoute = pathname === '/sign-in' || pathname === '/sign-up'
  const activeLink = pathname === '/' ? `/${hash || '#product'}` : browsingEvents ? '/events' : null

  useEffect(() => {
    if (menuOpen) navigation.current?.querySelector('a')?.focus()
  }, [menuOpen])

  return (
    <>
      <header className={`public-header${pathname === '/' ? ' landing-header' : ''}${isAuthRoute ? ' auth-header' : ''}`}>
        <div className="container header-inner">
          <Brand />
          <nav
            ref={navigation}
            className={`public-nav ${menuOpen ? 'is-open' : ''}`}
            id="public-nav"
            aria-label="Main navigation"
            onKeyDown={(event) => {
              if (menuOpen && event.key === 'Escape') {
                setMenuOpen(false)
                menuToggle.current?.focus()
              }
            }}
          >
            {productLinks.map(([label, href]) => (
              <Link key={href} to={href} aria-current={href === activeLink ? href.startsWith('/#') ? 'location' : 'page' : undefined}
                onClick={() => setMenuOpen(false)}>{label}</Link>
            ))}
            <Link className="mobile-sign-in" to={signedIn ? '/attendee' : '/sign-in'} aria-current={!signedIn && pathname === '/sign-in' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{signedIn ? 'My workspace' : 'Sign in'}</Link>
            <Link className="button button-primary mobile-sign-in" to="/organizer/events/new" onClick={() => setMenuOpen(false)}>Create an event <ArrowRight size={15} aria-hidden="true" /></Link>
          </nav>
          <div className="header-actions">
            <ThemeToggle />
            <Link to={signedIn ? '/attendee' : '/sign-in'} className="header-sign-in" aria-current={!signedIn && pathname === '/sign-in' ? 'page' : undefined}>{signedIn ? 'My workspace' : 'Sign in'}</Link>
            <Link to="/organizer/events/new" className="button button-primary button-small header-get-started">Create an event <ArrowRight size={14} aria-hidden="true" /></Link>
            <button
              ref={menuToggle}
              className="icon-button menu-toggle"
              type="button"
              aria-controls="public-nav"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className={isAuthRoute ? 'auth-main' : undefined}><Outlet /></main>
      <footer className={`site-footer${isAuthRoute ? ' auth-footer' : ''}`}>
        <div className="container footer-inner">
          <div><Brand /><p>Every seat deserves an attendee.</p></div>
          <nav aria-label="Footer">
            <Link to="/#how-it-works">How it works</Link>
            <Link to="/events">Discover events</Link>
            <Link to="/about">About</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
          </nav>
        </div>
      </footer>
    </>
  )
}
