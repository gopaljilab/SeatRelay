import { Armchair, Check, Play, RotateCcw, Send } from 'lucide-react'
import { lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import { demoCapacity, demoSeatToRelease, getSeatDemo, nextSeatStage, type SeatStage } from './seat-recovery'

const labels = {
  booked: { message: 'The room is fully reserved.', action: `Simulate cancellation (${demoSeatToRelease})`, icon: Play, step: 0 },
  released: { message: `Seat ${demoSeatToRelease} is free. The first person in line is next.`, action: 'Send seat offer', icon: Send, step: 1 },
  offered: { message: `Seat ${demoSeatToRelease} is held while the next person responds to their in-app offer.`, action: 'Accept offer', icon: Check, step: 2 },
  reassigned: { message: `Offer accepted. Seat ${demoSeatToRelease} went to the first person in line.`, action: 'Reset simulation', icon: RotateCcw, step: 3 },
}

const seatLabels = {
  confirmed: 'Confirmed', offered: 'Held for an offer', recovered: 'Recovered', available: 'Available',
}

const stepItems = [
  'Release seat D6',
  'Send a timed offer',
  'Confirm the new attendee',
] as const

function SeatTile({ className, title, children }: { className: string; title: string; children: ReactNode }) {
  return <div className={className} role="img" aria-label={title} title={title}>{children}</div>
}

const AnimatedSeat = lazy(() => import('./AnimatedSeat').catch(() => ({ default: SeatTile })))

export function SeatRecoveryDemo() {
  const [stage, setStage] = useState<SeatStage>('booked')
  const actionButton = useRef<HTMLButtonElement>(null)
  const { seats, occupied, waiting, recovered } = getSeatDemo(stage)
  const { message, action, icon: ActionIcon, step } = labels[stage]

  return (
    <div className="sim-layout">
      <div className="sim-copy">
        <p className="eyebrow dash-eyebrow">Interactive demo</p>
        <h2 className="section-title" id="simulator-title">
          <span>Give a cancelled seat</span>{' '}
          <em>a second chance.</em>
        </h2>
        <p className="section-copy">
          Try a cancellation in a 32-seat room. Follow seat {demoSeatToRelease} from the moment it opens until someone claims it.
        </p>

        <ol className="sim-steps" aria-label="Simulation steps">
          {stepItems.map((label, index) => {
            const state = index < step ? 'done' : index === step ? 'current' : 'upcoming'
            return (
              <li key={label} className={`sim-step is-${state}`}>
                <span className="sim-step-num" aria-hidden="true">
                  {state === 'done' ? <Check size={14} strokeWidth={2.7} /> : index + 1}
                </span>
                <span>{label}</span>
              </li>
            )
          })}
        </ol>

        <div className="sim-controls">
          <button
            ref={actionButton}
            className="button button-primary sim-primary-btn"
            type="button"
            onClick={() => setStage(nextSeatStage(stage))}
          >
            <ActionIcon size={15} aria-hidden="true" /> {action}
          </button>
          {(stage === 'released' || stage === 'offered') && (
            <button
              className="icon-button demo-reset"
              type="button"
              aria-label="Reset simulation"
              onClick={() => {
                actionButton.current?.focus()
                setStage('booked')
              }}
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <section className="seat-demo" aria-labelledby="demo-title">
        <div className="demo-head">
          <div>
            <h3 id="demo-title">Bengaluru Developer Meetup</h3>
            <p>Seat recovery simulator</p>
          </div>
          <span className="demo-label">Demo</span>
        </div>

        <div className="demo-body">
          <div className="stage-label"><span /> Stage <span /></div>
          <div className="seat-grid" role="group" aria-label="32-seat room map">
            {seats.map(({ label, status }) => {
              const className = `seat is-${status}`
              const title = `${label}: ${seatLabels[status]}`
              const animate = label === demoSeatToRelease && stage !== 'booked'
                && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
              const inner = (
                <>
                  <Armchair size={21} strokeWidth={1.85} aria-hidden="true" />
                  <span>{label}</span>
                </>
              )
              return animate ? (
                <Suspense key={label} fallback={<SeatTile className={className} title={title}>{inner}</SeatTile>}>
                  <AnimatedSeat key={stage} className={className} title={title}>{inner}</AnimatedSeat>
                </Suspense>
              ) : (
                <SeatTile key={label} className={className} title={title}>{inner}</SeatTile>
              )
            })}
          </div>

          <ul className="seat-legend" aria-label="Seat map legend">
            <li><i className="seat-dot is-confirmed" aria-hidden="true" /> Confirmed</li>
            <li><i className="seat-dot is-offered" aria-hidden="true" /> On hold</li>
            <li><i className="seat-dot is-recovered" aria-hidden="true" /> Recovered</li>
            <li><i className="seat-dot is-available" aria-hidden="true" /> Available</li>
          </ul>
        </div>

        <div className="demo-metrics" aria-live="polite" aria-atomic="true">
          <div><span>Reserved</span><strong>{occupied}<small> / {demoCapacity}</small></strong></div>
          <div><span>Waiting</span><strong>{waiting}</strong></div>
          <div><span>Recovered</span><strong className="green-text">{recovered}</strong></div>
        </div>
        <p className="sim-status" role="status">{message}</p>
      </section>
    </div>
  )
}
