const heroSeatStates = [
  'confirmed', 'confirmed', 'confirmed', 'recovered', 'confirmed',
  'confirmed', 'offered', 'confirmed', 'confirmed', 'confirmed',
  'recovered', 'confirmed', 'available', 'confirmed', 'confirmed',
] as const

export function HeroSeatMap() {
  return (
    <div
      className="hero-seat-map"
      id="hero-seat-map"
      role="img"
      aria-label="Illustrative live seat map: 11 confirmed, 2 recovered, 1 held for an offer, and 1 available seat"
    >
      <div className="hero-seat-map-head" aria-hidden="true">
        <span>Seat map</span>
        <span className="hero-seat-map-badge">Live</span>
      </div>
      <div className="hero-seat-map-grid" aria-hidden="true">
        {heroSeatStates.map((state, index) => (
          <span key={index} className={`hero-seat-pill is-${state}`} />
        ))}
      </div>
    </div>
  )
}
