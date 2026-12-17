import { CircleCheck, Clock3, Minus, Plus, Ticket, UsersRound } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { useLocation } from 'react-router'
import './walkthrough.css'

const steps = [
  {
    id: 'capacity',
    num: '01',
    label: 'Set capacity',
    text: 'Set your seat limit and registration deadline. Once the room fills up, new registrations join the waitlist.',
  },
  {
    id: 'offer',
    num: '02',
    label: 'Offer a seat',
    text: 'When a seat opens, the next eligible attendee receives an in-app offer. The seat stays held while they decide.',
  },
  {
    id: 'check-in',
    num: '03',
    label: 'Check in',
    text: 'Scan QR tickets at the door. The organizer can see which recovered seats turned into actual check-ins.',
  },
] as const

type StepId = typeof steps[number]['id']

export function SeatWalkthrough() {
  const { hash } = useLocation()
  const [selection, setSelection] = useState({ hash, index: -1 })
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const anchorIndex = steps.findIndex(({ id }) => hash === `#walkthrough-${id}`)
  const active = selection.hash === hash && selection.index >= 0 ? selection.index : Math.max(0, anchorIndex)

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = steps.length - 1
    const next = {
      ArrowRight: (index + 1) % steps.length,
      ArrowDown: (index + 1) % steps.length,
      ArrowLeft: (index + last) % steps.length,
      ArrowUp: (index + last) % steps.length,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setSelection({ hash, index: next })
    tabs.current[next]?.focus()
  }

  const current = steps[active]

  return (
    <section className="landing-walkthrough section-space" id="how-it-works" tabIndex={-1}
      aria-labelledby="flow-title" data-scroll-section>
      <div className="container">
        <div className="section-heading-center" data-scroll-reveal>
          <p className="eyebrow centered-eyebrow">How it works</p>
          <h2 className="section-title" id="flow-title">From sign-up to check-in.</h2>
        </div>

        <div className="walkthrough-grid">
          <div className="walkthrough-accordion" role="tablist" aria-orientation="vertical" aria-label="Walkthrough steps">
            {steps.map(({ id, num, label, text }, index) => {
              const isOpen = index === active
              return (
                <div className={`walkthrough-item${isOpen ? ' is-open' : ''}`} key={id}>
                  <button
                    ref={(element) => { tabs.current[index] = element }}
                    id={`walkthrough-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={isOpen}
                    aria-controls={`walkthrough-panel-${id}`}
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => setSelection({ hash, index })}
                    onKeyDown={(event) => handleKeys(event, index)}
                  >
                    <span className="walkthrough-trigger-left">
                      <span className="walkthrough-num">{num}</span>
                      <span className="walkthrough-label">{label}</span>
                    </span>
                    <span className="walkthrough-toggle" aria-hidden="true">
                      {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                    </span>
                  </button>
                  {isOpen && <p className="walkthrough-item-copy">{text}</p>}
                </div>
              )
            })}
          </div>

          <div
            className="walkthrough-backdrop"
            role="tabpanel"
            id={`walkthrough-panel-${current.id}`}
            aria-labelledby={`walkthrough-${current.id}`}
            tabIndex={0}
          >
            <div data-preview-step={current.id} className="walkthrough-visual">
              <div className="walkthrough-visual-header">
                <Ticket size={16} aria-hidden="true" />
                <strong>Bengaluru Developer Meetup</strong>
              </div>
              <StepPreview step={current.id} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function StepPreview({ step }: { step: StepId }) {
  if (step === 'offer') {
    return (
      <div className="walkthrough-visual-main">
        <p className="walkthrough-kicker">Timed in-app offer</p>
        <div className="walkthrough-offer">
          <span className="walkthrough-ticket"><Ticket size={17} aria-hidden="true" /> D6</span>
          <div>
            <strong>Seat offer sent</strong>
            <p>Held for the next person on the waitlist</p>
          </div>
        </div>
        <p className="walkthrough-meta"><Clock3 size={15} aria-hidden="true" /> Up to 15 minutes to accept</p>
      </div>
    )
  }

  const checkedIn = step === 'check-in'
  return (
    <div className="walkthrough-visual-main">
      <p className="walkthrough-kicker">{checkedIn ? 'Door check-in' : 'Venue capacity'}</p>
      <div className="walkthrough-count">
        <strong>{checkedIn ? '27 / 32' : '32'}</strong>
        <span>{checkedIn ? 'checked in' : 'seats'}</span>
      </div>
      <div className="walkthrough-bars" aria-hidden="true">
        {Array.from({ length: 32 }, (_, index) => (
          <span className={!checkedIn || index < 27 ? 'is-filled' : undefined} key={index} />
        ))}
      </div>
      <p className={`walkthrough-meta${checkedIn ? ' is-green' : ''}`}>
        {checkedIn
          ? <><CircleCheck size={15} aria-hidden="true" /> 4 recovered attendees checked in</>
          : <><UsersRound size={15} aria-hidden="true" /> 8 people on the waitlist</>}
      </p>
    </div>
  )
}
