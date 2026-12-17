import { Armchair, ArrowRight, Clock3, Ticket } from 'lucide-react'
import { lazy, Suspense, useRef } from 'react'
import { Link } from 'react-router'
import { PageState } from '../../components/ui'
import { HeroAuditorium } from './HeroAuditorium'
import { SeatRecoveryDemo } from './SeatRecoveryDemo'
import { SeatWalkthrough } from './SeatWalkthrough'
import { OrganizerPreview } from './OrganizerPreview'
import { useLandingMotion } from './useLandingMotion'
import '@fontsource-variable/inter'
import './landing-page.css'

const ImpactCalculator = lazy(() => import('./ImpactCalculator'))

const exampleFigures = [
  ['Venue seats', 200],
  ['People waiting', 80],
  ['Seats at risk', 50],
] as const

const totalGapDots = 200
const expectedArrivals = 150

const communities = [
  {
    title: 'Developer meetups',
    text: 'Offer last-minute openings to developers waiting for a spot.',
    pos: 'center 0%',
  },
  {
    title: 'Colleges & hackathons',
    text: 'Give every team a fair chance at a limited number of places.',
    pos: 'center 50%',
  },
  {
    title: 'Conferences & workshops',
    text: 'Set a room limit and track attendance at the door.',
    pos: 'center 100%',
  },
] as const

const questions = [
  [
    'What happens when someone cancels?',
    'SeatRelay automatically reserves the released seat for the next eligible person on the waitlist and sends them a timed in-app offer. If it expires, SeatRelay offers the seat to the next person in line.',
  ],
  [
    'Can SeatRelay overbook an event?',
    'SeatRelay counts active seat offers and confirmed registrations against the same venue capacity. Attendance estimates have no effect on that limit.',
  ],
  [
    'How do I accept an offer and get my ticket?',
    'Open Seat offers in your attendee workspace and accept before the deadline. Once your seat is confirmed, open Digital tickets to find the QR code for check-in.',
  ],
] as const

const ctaBarcode = [
  [0, 3], [6, 1.5], [10, 4], [17, 2], [22, 1.5], [26, 3], [32, 2], [37, 4], [44, 1.5],
  [48, 2.5], [53, 1.5], [57, 3.5], [63, 2], [68, 1.5], [72, 3], [78, 2], [83, 4], [90, 1.5],
  [94, 2.5], [99, 2], [104, 3.5], [110, 1.5], [114, 2], [119, 3.5], [125, 2], [130, 1.5],
  [134, 3], [140, 2], [145, 3], [151, 1.5], [155, 4], [162, 2], [167, 1.5], [171, 3],
  [177, 2], [182, 4], [189, 1.5], [193, 2.5], [198, 2], [203, 3.5], [209, 2], [214, 3],
] as const

function LandingActions({ primaryLabel = 'Create an event', withSecondArrow = false }: { primaryLabel?: string; withSecondArrow?: boolean }) {
  return (
    <div className="landing-actions">
      <Link className="button button-primary" to="/organizer/events/new">
        {primaryLabel} <ArrowRight size={17} aria-hidden="true" />
      </Link>
      <Link className="button button-outline" to="/events">
        Discover events {withSecondArrow && <ArrowRight size={17} aria-hidden="true" />}
      </Link>
    </div>
  )
}

export function LandingPage() {
  const landing = useRef<HTMLDivElement>(null)
  useLandingMotion(landing)

  return (
    <div className="landing-page" ref={landing}>
      {/* 01 Hero */}
      <section className="hero" id="product" tabIndex={-1}>
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow hero-eyebrow"><Ticket size={18} strokeWidth={1.9} aria-hidden="true" /> Event capacity management</p>
            <h1><span>Turn cancellations</span> <em>into full seats.</em></h1>
            <p className="hero-description">
              When someone cancels, SeatRelay sends a timed in-app offer to the next person on your waitlist. Track who shows up with QR check-in.
            </p>
            <LandingActions />
          </div>
          <div className="hero-auditorium-col">
            <HeroAuditorium />
          </div>
        </div>
      </section>

      {/* 02 Seat recovery simulator */}
      <section className="sim-band section-space" id="seat-demo" tabIndex={-1} aria-label="Interactive seat recovery simulator">
        <div className="container">
          <SeatRecoveryDemo />
        </div>
      </section>

      {/* 03 Attendance gap */}
      <section className="problem" aria-labelledby="problem-title" data-scroll-section>
        <div className="container problem-inner">
          <div className="problem-copy">
            <p className="eyebrow light-eyebrow dash-eyebrow">Illustrative event</p>
            <h2 id="problem-title">“Sold out” can still mean empty seats.</h2>
            <p>Even with 80 people waiting, a 25% no-show rate could leave 50 seats empty in a 200-seat venue.</p>
          </div>
          <div className="problem-visual">
            <div
              className="gap-dots"
              role="img"
              aria-label="200 venue seats: 150 expected arrivals and 50 seats at risk"
            >
              {Array.from({ length: totalGapDots }, (_, index) => (
                <span key={index} className={index < expectedArrivals ? 'is-expected' : 'is-risk'} aria-hidden="true" />
              ))}
            </div>
            <div className="problem-numbers">
              {exampleFigures.map(([label, value]) => (
                <div key={label}>
                  <strong>
                    <span className="sr-only">{value}</span>
                    <span aria-hidden="true" data-scroll-count>{value}</span>
                  </strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 04 How it works */}
      <SeatWalkthrough />

      {/* 05 Organizer dashboard */}
      <OrganizerPreview />

      {/* 06 Product features */}
      <section className="features-band section-space" id="features" tabIndex={-1} aria-labelledby="capabilities-title" data-scroll-section>
        <div className="container">
          <div className="section-heading-center">
            <p className="eyebrow centered-eyebrow">Product features</p>
            <h2 className="section-title" id="capabilities-title">Know where every seat stands.</h2>
          </div>

          <div className="feature-showcase-grid" data-scroll-reveal>
            <article className="feature-item">
              <div className="feature-art" aria-hidden="true">
                <div className="art-queue">
                  <span className="is-active">01</span>
                  <span>02</span>
                  <span>03</span>
                </div>
              </div>
              <h3>Fair waitlists</h3>
              <p>Offer seats in order so everyone knows where they stand.</p>
            </article>

            <article className="feature-item">
              <div className="feature-art" aria-hidden="true">
                <div className="art-timer">
                  <Clock3 size={18} strokeWidth={2.2} />
                  <span>04:59</span>
                </div>
              </div>
              <h3>Timed offers</h3>
              <p>Hold each seat until the person responds or the offer expires.</p>
            </article>

            <article className="feature-item">
              <div className="feature-art" aria-hidden="true">
                <div className="art-capacity">
                  <div className="art-capacity-top">
                    <strong>30 + 2</strong>
                    <span>/ 32</span>
                  </div>
                  <div className="art-capacity-bar">
                    <i className="is-booked" />
                    <i className="is-held" />
                  </div>
                </div>
              </div>
              <h3>Capacity limits</h3>
              <p>Count offers and bookings together to avoid overbooking.</p>
            </article>

            <article className="feature-item">
              <div className="feature-art" aria-hidden="true">
                <div className="art-bars">
                  {[22, 34, 46, 62, 78, 94].map((h, i) => (
                    <span key={h} style={{ height: `${h}%` }} className={i < 2 ? 'is-soft' : undefined} />
                  ))}
                </div>
              </div>
              <h3>Attendance insights</h3>
              <p>Compare bookings, recovered seats and actual check-ins.</p>
            </article>
          </div>
        </div>
      </section>

      {/* 07 Impact calculator */}
      <section className="landing-impact section-space" id="impact" tabIndex={-1} aria-labelledby="impact-title" data-scroll-section>
        <div className="container">
          <Suspense fallback={<PageState kind="loading" title="Loading calculator…" />}>
            <ImpactCalculator />
          </Suspense>
        </div>
      </section>

      {/* 08 Communities */}
      <section className="communities-band section-space" aria-labelledby="use-cases-title" data-scroll-section>
        <div className="container">
          <p className="eyebrow dash-eyebrow">Who it’s for</p>
          <h2 className="section-title" id="use-cases-title">Built for rooms in demand.</h2>
          <p className="section-copy">Starting with event communities in Bengaluru.</p>
          <div className="communities-grid" data-scroll-reveal>
            {communities.map(({ title, text, pos }) => (
              <article className="community-card" key={title}>
                <div
                  className="photo"
                  role="img"
                  aria-label={`Illustration of ${title.toLowerCase()}`}
                  style={{ backgroundPosition: pos }}
                />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 09 FAQ */}
      <section className="faq-band section-space" id="faq" tabIndex={-1} aria-labelledby="faq-title" data-scroll-section>
        <div className="container faq-grid">
          <div>
            <p className="eyebrow dash-eyebrow">FAQ</p>
            <h2 className="section-title" id="faq-title">Common questions</h2>
            <p className="section-copy">About waitlists, capacity and QR tickets.</p>
          </div>
          <div className="faq-list" data-scroll-reveal>
            {questions.map(([question, answer], index) => (
              <details key={question} name="seatrelay-faq" open={index === 0}>
                <summary>
                  <span>{question}</span>
                  <span className="faq-symbol" aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 10 Closing CTA */}
      <section className="container closing-cta-wrap" data-scroll-reveal data-scroll-section>
        <div className="final-cta">
          <div className="final-cta-copy">
            <h2>Make room for the next attendee.</h2>
            <p>Host your own event or find a seat at the next one.</p>
            <div className="landing-actions">
              <Link className="button cta-btn-white" to="/organizer/events/new">
                Create an event <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link className="button cta-btn-ghost" to="/events">
                Discover events
              </Link>
            </div>
          </div>

          <div className="cta-tickets" aria-hidden="true">
            <div className="cta-ticket-back" />
            <div className="cta-ticket-front">
              <div className="cta-ticket-head">
                <span className="cta-ticket-brand">
                  <span className="cta-ticket-mark">
                    <Armchair size={14} strokeWidth={2.3} />
                  </span>
                  <span>Seat<strong>Relay</strong></span>
                </span>
                <Armchair size={26} strokeWidth={1.75} className="cta-ticket-chair" />
              </div>
              <div className="cta-ticket-meta">
                <div>
                  <small>ROW</small>
                  <strong>B</strong>
                </div>
                <div>
                  <small>SEAT</small>
                  <strong>12</strong>
                </div>
              </div>
              <span className="cta-ticket-perf" />
              <svg className="cta-ticket-barcode" viewBox="0 0 218 32" preserveAspectRatio="none">
                {ctaBarcode.map(([x, w]) => (
                  <rect key={x} x={x} y={0} width={w} height={32} rx={0.6} fill="currentColor" />
                ))}
              </svg>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
