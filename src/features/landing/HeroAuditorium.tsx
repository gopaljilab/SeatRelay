import { Armchair, Check } from 'lucide-react'

const barcodeBars = [
  [0, 3], [5, 1.5], [8.5, 2], [13, 3.5], [18.5, 1.5],
  [22, 2.5], [26.5, 1.5], [30, 3], [35, 2], [39, 1.5],
  [42.5, 3], [47.5, 2],
] as const

export function HeroAuditorium() {
  return (
    <figure
      className="hero-auditorium"
      aria-label="Illustrative tiered auditorium seating showing seat B12 released and offered to the waitlist, then confirmed with a ticket"
    >
      <div className="hero-auditorium-stage">
        <img
          className="hero-auditorium-img is-light"
          src="/hero-auditorium-light.jpg"
          width={1152}
          height={864}
          alt=""
          decoding="async"
        />
        <img
          className="hero-auditorium-img is-dark"
          src="/hero-auditorium-dark.jpg"
          width={1152}
          height={864}
          alt=""
          decoding="async"
        />
      </div>

      <svg
        className="hero-seat-arrow"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          className="hero-seat-arrow-halo"
          d="M 31 15.5 C 43 16.5 48.5 24 49.5 36.2"
          fill="none"
        />
        <path
          className="hero-seat-arrow-line"
          d="M 31 15.5 C 43 16.5 48.5 24 49.5 36.2"
          fill="none"
        />
        <circle
          className="hero-seat-arrow-dot"
          cx="49.5"
          cy="37.2"
          r="1.35"
        />
      </svg>

      <div className="hero-callout-pill" aria-hidden="true">
        <span className="hero-callout-icon">
          <Armchair size={17} strokeWidth={2.1} />
        </span>
        <strong>Seat B12 released</strong>
      </div>

      <div className="hero-ticket-stub" aria-hidden="true">
        <span className="hero-ticket-check">
          <Check size={17} strokeWidth={2.6} />
        </span>
        <div className="hero-ticket-copy">
          <strong>Waitlist offer accepted</strong>
          <span>Seat B12 confirmed</span>
        </div>
        <span className="hero-ticket-divider" />
        <svg className="hero-ticket-barcode" viewBox="0 0 50 38" width="50" height="38">
          {barcodeBars.map(([x, w]) => (
            <rect key={x} x={x} y={0} width={w} height={38} rx={0.6} fill="currentColor" />
          ))}
        </svg>
      </div>
    </figure>
  )
}
