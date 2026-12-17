import { useQuery } from '@tanstack/react-query'
import { ChevronRight, LayoutDashboard, Menu, Plus, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Outlet, Link, NavLink, useLocation } from 'react-router'
import { Brand, ThemeToggle } from '../../components/ui'
import { useAuthSession } from '../auth/session'
import { listOrganizations, organizationKey } from '../organizations/organization-data'
import { useMySeats, useSeatClock } from '../registrations/seat-data'
import { workspacePages, type Role } from './workspace-pages'
import '@fontsource-variable/inter'
import './organizer-dashboard.css'
import './attendee.css'

function initialsOf(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'SR'
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
}

export function Workspace({ role }: { role: Role }) {
  const organizer = role === 'organizer'
  const { pathname } = useLocation()
  const { data } = useAuthSession()
  const userId = data?.user.id ?? ''
  const userEmail = data?.user.email ?? ''
  const organizations = useQuery({
    queryKey: organizationKey(userId), queryFn: () => listOrganizations(userId),
    enabled: Boolean(userId), refetchInterval: 15_000,
  })
  const attendeeSeats = useMySeats(!organizer && userId ? userId : undefined)
  const seatClock = useSeatClock(
    (attendeeSeats.data ?? []).map((seat) => (seat.event_status === 'published' && seat.offer_id ? seat.offer_deadline : null)),
  )
  const hasActiveOffer = Boolean(attendeeSeats.data?.some((seat) =>
    seat.event_status === 'published' && seat.offer_id && seat.offer_deadline && Date.parse(seat.offer_deadline) > seatClock,
  ))
  const managesEvents = organizations.data?.some(({ access }) => access === 'owner' || access === 'organizer') ?? false
  const primaryOrg = organizations.data?.find(({ access }) => access === 'owner' || access === 'organizer') ?? organizations.data?.[0]
  const pages = organizer && userId && !managesEvents
    ? workspacePages.organizer.filter(({ path }) => path === 'settings') : workspacePages[role]
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const activePage = workspacePages[role].find(({ path }) =>
    pathname === `/${role}/${path}` || pathname.startsWith(`/${role}/${path}/`),
  )
  const isPreview = organizer && (pathname === '/organizer/preview' || (!userId && (pathname === '/organizer' || pathname === '/organizer/')))
  const isOverviewRoute = pathname === '/organizer' || pathname === '/organizer/' || pathname === '/organizer/preview'

  useEffect(() => {
    if (organizer && menuOpen) closeButton.current?.focus()
  }, [organizer, menuOpen])

  function closeMenu() {
    setMenuOpen(false)
    menuButton.current?.focus()
  }

  if (!organizer) {
    const profileLabel = userEmail ? userEmail.split('@')[0] : ''
    const avatarText = profileLabel ? initialsOf(profileLabel) : 'SR'
    return (
      <div
        className="workspace is-attendee"
        onKeyDown={(event) => {
          if (menuOpen && event.key === 'Escape') closeMenu()
        }}
      >
        <header className="att-header">
          <div className="att-wrap att-bar">
            <Brand />
            <nav id="workspace-links" className={`att-nav${menuOpen ? ' is-open' : ''}`} aria-label="attendee workspace navigation">
              <NavLink to="/attendee" end onClick={() => setMenuOpen(false)}>Overview</NavLink>
              <Link to="/events" onClick={() => setMenuOpen(false)}>Discover</Link>
              {pages.filter(({ path }) => path !== 'settings').map(({ path, title }) => (
                <NavLink key={path} to={`/attendee/${path}`} end onClick={() => setMenuOpen(false)}>
                  {title}
                  {path === 'offers' && hasActiveOffer && <span className="att-offer-dot" aria-label="Active offer" />}
                </NavLink>
              ))}
              {menuOpen && (
                <>
                  <NavLink to="/attendee/settings" onClick={() => setMenuOpen(false)}>Account settings</NavLink>
                  {!userId
                    ? <Link to="/organizer/preview" onClick={() => setMenuOpen(false)}>Organizer preview</Link>
                    : managesEvents
                      ? <Link to="/organizer" onClick={() => setMenuOpen(false)}>Switch to organizer</Link>
                      : null}
                </>
              )}
            </nav>
            <div className="att-actions">
              {!userId ? <Link className="switch-workspace" to="/organizer/preview">organizer preview</Link>
                : managesEvents ? <Link className="switch-workspace" to="/organizer">Switch to organizer</Link>
                : <Link className="switch-workspace" to="/events">Browse events</Link>}
              <ThemeToggle />
              <Link
                className="att-avatar"
                to={userId ? '/attendee/settings' : '/sign-in'}
                aria-label={userId ? `${avatarText} Account settings` : 'Sign in'}
                title={userEmail || 'Sign in'}
              >
                {userId ? avatarText : <User size={17} aria-hidden="true" />}
              </Link>
              <button
                className="button button-outline button-small att-menu-btn"
                type="button"
                ref={menuButton}
                aria-label="Workspace menu"
                aria-expanded={menuOpen}
                aria-controls="workspace-links"
                onClick={() => setMenuOpen(!menuOpen)}
              >
                {menuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
                <span>Menu</span>
              </button>
            </div>
          </div>
        </header>
        <main className="workspace-content" id="content" tabIndex={-1}><Outlet /></main>
        <footer className="att-footer">
          <div className="att-wrap att-footer-inner">
            <span>SeatRelay · Attendee workspace</span>
            <nav aria-label="Attendee footer">
              <Link to="/events">Discover events</Link>
              <Link to="/attendee/tickets">Tickets</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
            </nav>
          </div>
        </footer>
      </div>
    )
  }

  const orgLabel = primaryOrg?.name ?? (isPreview ? 'Sample workspace' : 'Organizer workspace')
  const orgSub = primaryOrg ? `${primaryOrg.access} workspace` : isPreview ? 'Illustrative data' : 'Select or create an org'
  const profileLabel = userEmail ? userEmail.split('@')[0] : 'Preview mode'
  const profileSub = userEmail ? (managesEvents ? 'Organizer' : 'Member') : 'Not signed in'

  return (
    <div
      className={`workspace is-organizer${menuOpen ? ' is-drawer-open' : ''}`}
      onKeyDown={(event) => {
        if (menuOpen && event.key === 'Escape') closeMenu()
      }}
    >
      <div className="org-veil" aria-hidden="true" onClick={closeMenu} />
      <aside className="workspace-nav" aria-label="Organizer sidebar">
        <div className="workspace-nav-top">
          <Brand />
          <button
            ref={closeButton}
            type="button"
            className="org-close-btn"
            aria-label="Close workspace menu"
            onClick={closeMenu}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="org-workspace-chip">
          <span className="org-avatar is-v1" aria-hidden="true">{initialsOf(orgLabel)}</span>
          <div style={{ minWidth: 0 }}>
            <strong>{orgLabel}</strong>
            <small>{orgSub}</small>
          </div>
        </div>

        <nav id="workspace-links" aria-label="organizer workspace navigation">
          <NavLink
            to="/organizer"
            end
            className={({ isActive }) => (isActive || isOverviewRoute ? 'active' : undefined)}
            onClick={() => setMenuOpen(false)}
          >
            <LayoutDashboard size={18} aria-hidden="true" /> Overview
          </NavLink>
          <p className="org-nav-section-label">Event tools</p>
          {pages.map(({ path, title, icon: Icon }) => (
            <NavLink key={path} to={`/organizer/${path}`} end={path !== 'events'} onClick={() => setMenuOpen(false)}>
              <Icon size={18} aria-hidden="true" /> {title}
            </NavLink>
          ))}
        </nav>

        <div className="org-side-bottom">
          {(managesEvents || !userId) && (
            <Link className="button button-outline org-create-side" to="/organizer/events/new" onClick={() => setMenuOpen(false)}>
              <Plus size={16} aria-hidden="true" /> Create event
            </Link>
          )}
          <Link className="org-profile" to={userId ? '/account' : '/sign-in'} onClick={() => setMenuOpen(false)}>
            <span className="org-avatar" aria-hidden="true">{initialsOf(profileLabel)}</span>
            <div>
              <strong>{profileLabel}</strong>
              <small>{profileSub}</small>
            </div>
          </Link>
        </div>
      </aside>

      <div className="workspace-body">
        <header className="workspace-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button
              ref={menuButton}
              type="button"
              className="org-menu-btn"
              aria-label="Workspace menu"
              aria-expanded={menuOpen}
              aria-controls="workspace-links"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <Menu size={21} aria-hidden="true" />
            </button>
            <div className="org-crumb">
              {activePage?.path === 'events' ? (
                <strong>Events</strong>
              ) : (
                <>
                  <Link to="/organizer/events">Events</Link>
                  <ChevronRight size={15} className="org-crumb-sep" aria-hidden="true" />
                  <strong>{activePage?.title ?? 'Overview'}</strong>
                </>
              )}
            </div>
          </div>

          <div className="org-topbar-actions">
            {isPreview && <span className="org-sample-pill">Sample data</span>}
            {!userId
              ? <Link className="switch-workspace" to="/attendee">attendee preview</Link>
              : <Link className="switch-workspace" to="/attendee">Switch to attendee</Link>}
            <ThemeToggle />
          </div>
        </header>
        <main className="workspace-content" id="content" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  )
}
