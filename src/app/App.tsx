import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router'
import { PublicLayout } from '../components/public-layout'
import { PageState } from '../components/ui'
import { LandingPage } from '../features/landing/LandingPage'
import { useAuthSession } from '../features/auth/session'
import { Workspace } from '../features/workspaces/Workspace'
import { RouteErrorBoundary } from './RouteErrorBoundary'
import {
  SampleEventDetails, SampleEventDiscovery, InfoPage, NotFound,
} from '../pages/PreviewPages'

const Dashboard = lazy(() => import('../features/workspaces/Dashboard').then(({ Dashboard }) => ({ default: Dashboard })))
const AuthPage = lazy(() => import('../features/auth/AuthPage').then(({ AuthPage }) => ({ default: AuthPage })))
const AccountSettings = lazy(() => import('../features/auth/AccountSettings').then(({ AccountSettings }) => ({ default: AccountSettings })))
const OrganizationSettings = lazy(() => import('../features/organizations/OrganizationSettings').then(({ OrganizationSettings }) => ({ default: OrganizationSettings })))
const OrganizerEvents = lazy(() => import('../features/events/OrganizerEvents').then(({ OrganizerEvents }) => ({ default: OrganizerEvents })))
const PublicDiscovery = lazy(() => import('../features/events/PublicEvents').then(({ PublicDiscovery }) => ({ default: PublicDiscovery })))
const PublicEventDetails = lazy(() => import('../features/events/PublicEvents').then(({ PublicEventDetails }) => ({ default: PublicEventDetails })))
const AttendeeSeats = lazy(() => import('../features/registrations/AttendeeSeats').then(({ AttendeeSeats }) => ({ default: AttendeeSeats })))
const AttendeeTickets = lazy(() => import('../features/tickets/AttendeeTickets').then(({ AttendeeTickets }) => ({ default: AttendeeTickets })))
const OrganizerCheckIn = lazy(() => import('../features/tickets/OrganizerCheckIn').then(({ OrganizerCheckIn }) => ({ default: OrganizerCheckIn })))
const OrganizerAnalytics = lazy(() => import('../features/analytics/OrganizerAnalytics').then(({ OrganizerAnalytics }) => ({ default: OrganizerAnalytics })))
const attendeeSeatPaths = ['events', 'waitlist', 'offers', 'notifications'] as const
// The Amplify transport already retries recoverable data requests.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const accountLoading = <PageState kind="loading" title="Loading account services…" />
const eventsLoading = <PageState kind="loading" title="Loading events…" />

function RouteFocus() {
  const { pathname, hash, key, state } = useLocation()
  const smoothAnchor = useNavigationType() !== 'POP' && state?.smoothAnchor === true
  const previousPath = useRef(pathname)
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1))
      target?.focus({ preventScroll: true })
      const animate = smoothAnchor && window.matchMedia('(prefers-reduced-motion: no-preference)').matches
      target?.scrollIntoView({ behavior: animate ? 'smooth' : 'auto' })
    } else if (previousPath.current !== pathname) {
      document.getElementById('content')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
    previousPath.current = pathname
  }, [pathname, hash, key, smoothAnchor])
  return null
}

function OrganizerHome() {
  const session = useAuthSession()
  if (session.isPending) return accountLoading
  return session.data?.user ? <OrganizerAnalytics /> : <Dashboard role="organizer" />
}

function AttendeeHome() {
  const session = useAuthSession()
  if (session.isPending) return accountLoading
  return session.data?.user ? <AttendeeSeats view="overview" /> : <Dashboard role="attendee" />
}

function AppRoutes() {
  const { pathname } = useLocation()
  return (
    <>
      <a className="skip-link" href="#content">Skip to content</a>
      <RouteFocus />
      <RouteErrorBoundary pathname={pathname}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<LandingPage />} />
            <Route path="events" element={<Suspense fallback={eventsLoading}><PublicDiscovery /></Suspense>} />
            <Route path="events/:id" element={<Suspense fallback={eventsLoading}><PublicEventDetails /></Suspense>} />
            <Route path="demo/events" element={<SampleEventDiscovery />} />
            <Route path="demo/events/:slug" element={<SampleEventDetails />} />
            <Route path="about" element={<InfoPage page="about" />} />
            <Route path="how-it-works" element={<Navigate to="/#how-it-works" replace />} />
            <Route path="privacy" element={<InfoPage page="privacy" />} />
            <Route path="terms" element={<InfoPage page="terms" />} />
            <Route path="sign-in" element={<Suspense fallback={accountLoading}><AuthPage mode="sign-in" /></Suspense>} />
            <Route path="sign-up" element={<Suspense fallback={accountLoading}><AuthPage mode="sign-up" /></Suspense>} />
            <Route path="account" element={<section className="container section-space content-page"><Suspense fallback={accountLoading}><AccountSettings /></Suspense></section>} />
            <Route path="*" element={<NotFound />} />
          </Route>
          {(['organizer', 'attendee'] as const).map((role) => (
            <Route key={role} path={role} element={<Workspace role={role} />}>
              <Route index element={<Suspense fallback={<PageState kind="loading" title="Loading workspace…" />}>
                {role === 'organizer' ? <OrganizerHome /> : <AttendeeHome />}
              </Suspense>} />
              {role === 'attendee' && attendeeSeatPaths.map((view) => <Route key={view} path={view}
                element={<Suspense fallback={accountLoading}><AttendeeSeats view={view} /></Suspense>} />)}
              {role === 'attendee' && <Route path="tickets" element={<Suspense fallback={accountLoading}><AttendeeTickets /></Suspense>} />}
              <Route path="settings" element={<Suspense fallback={accountLoading}>{role === 'organizer' ? <OrganizationSettings /> : <AccountSettings />}</Suspense>} />
              {role === 'organizer' && (
                <>
                  <Route path="events" element={<Suspense fallback={eventsLoading}><OrganizerEvents view="list" /></Suspense>} />
                  <Route path="events/new" element={<Suspense fallback={eventsLoading}><OrganizerEvents view="create" /></Suspense>} />
                  <Route path="events/:id/edit" element={<Suspense fallback={eventsLoading}><OrganizerEvents view="edit" /></Suspense>} />
                  <Route path="events/:id/activity" element={<Suspense fallback={eventsLoading}><OrganizerEvents view="activity" /></Suspense>} />
                  {['registrations', 'waitlist', 'allocation'].map((path) => (
                    <Route key={path} path={path} element={<Navigate to="/organizer/events" replace />} />
                  ))}
                  <Route path="check-in" element={<Suspense fallback={eventsLoading}><OrganizerCheckIn /></Suspense>} />
                  <Route path="analytics" element={<Suspense fallback={accountLoading}><OrganizerAnalytics /></Suspense>} />
                  <Route path="preview" element={<Suspense fallback={eventsLoading}><Dashboard role="organizer" /></Suspense>} />
                </>
              )}
            </Route>
          ))}
        </Routes>
      </RouteErrorBoundary>
    </>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><AppRoutes /></BrowserRouter>
    </QueryClientProvider>
  )
}
