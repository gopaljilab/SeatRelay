import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from '../../lib/validation'
import { estimateRecovery, type ImpactInputs } from './seat-recovery'

const range = (max: number, min = 0) => {
  const message = `Enter a number from ${min} to ${max}.`
  return z.number({ error: message }).min(min, message).max(max, message)
}

const schema = z.object({
  capacity: range(100_000, 1).int('Enter a whole number.'),
  noShowRate: range(100),
  waitlist: range(100_000).int('Enter a whole number.'),
  acceptanceRate: range(100),
  attendanceRate: range(100),
})

const defaults: ImpactInputs = { capacity: 200, noShowRate: 25, waitlist: 80, acceptanceRate: 80, attendanceRate: 75 }
const fields = [
  { name: 'capacity', label: 'Venue capacity', min: 1, max: 100_000, full: false },
  { name: 'waitlist', label: 'People on the waitlist', min: 0, max: 100_000, full: false },
  { name: 'noShowRate', label: 'Expected no-shows (%)', min: 0, max: 100, full: false },
  { name: 'acceptanceRate', label: 'Offer acceptance (%)', min: 0, max: 100, full: false },
  { name: 'attendanceRate', label: 'Attendance after acceptance (%)', min: 0, max: 100, full: true },
] as const

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
const displayOccupancy = (percent: number) => percent < 100 && percent > 99.99 ? '>99.99%' : `${number.format(percent)}%`

const ringRadius = 40
const ringCircumference = 2 * Math.PI * ringRadius

export default function ImpactCalculator() {
  const [applied, setApplied] = useState(defaults)
  const estimate = estimateRecovery(applied)
  const clampedPct = Math.max(0, Math.min(100, estimate.occupancy))
  const dashOffset = ringCircumference * (1 - clampedPct / 100)

  const { register, handleSubmit, formState: { errors, isDirty }, reset } = useForm<ImpactInputs>({
    resolver: zodResolver(schema), defaultValues: defaults,
  })

  return (
    <div className="impact-grid">
      <div className="impact-left" data-scroll-reveal>
        <p className="eyebrow dash-eyebrow">Impact calculator</p>
        <h2 className="section-title" id="impact-title">
          <span>How many seats</span>{' '}
          <span>could you <em>recover?</em></span>
        </h2>
        <p className="section-copy">Use your own numbers to estimate how many more people could attend.</p>

        <div className="impact-summary" aria-live="polite" aria-atomic="true">
          <div className="impact-ring" aria-hidden="true">
            <svg viewBox="0 0 96 96" width="96" height="96">
              <circle cx="48" cy="48" r={ringRadius} fill="none" stroke="var(--brand-soft)" strokeWidth="8" />
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke="var(--brand)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 48 48)"
              />
            </svg>
            <span className="impact-ring-text">{displayOccupancy(estimate.occupancy)}</span>
          </div>
          <div className="impact-summary-copy">
            <span className="impact-summary-label">Projected attendance</span>
            <p className="impact-summary-value">
              <strong>{number.format(estimate.projectedAttendance)}</strong>{' '}
              <span>/ {number.format(applied.capacity)} seats</span>
            </p>
            <p className="impact-summary-delta">+{number.format(estimate.recoveredAttendees)} recovered attendees</p>
          </div>
        </div>
      </div>

      <div className="panel calculator-panel">
        <h3>Your event</h3>
        <form onSubmit={handleSubmit((values) => { setApplied(values); reset(values) })} noValidate>
          {fields.map(({ name, label, min, max, full }) => (
            <div className={`field${full ? ' field-span' : ''}`} key={name}>
              <label htmlFor={name}>{label}</label>
              <input
                type="number"
                inputMode={max === 100 ? 'decimal' : 'numeric'}
                min={min}
                max={max}
                step={max === 100 ? 'any' : 1}
                id={name}
                {...register(name, { valueAsNumber: true })}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
              />
              {errors[name] && <p className="field-error" id={`${name}-error`}>{errors[name].message}</p>}
            </div>
          ))}
          <button className="button button-primary field-span calc-submit" type="submit">
            Calculate impact <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
        {isDirty && <p className="form-hint">Calculate again to apply your changes.</p>}
        <details className="impact-formula">
          <summary><ChevronDown size={15} aria-hidden="true" /> Formula and assumptions</summary>
          <p>A full initial booking is assumed. The model estimates {number.format(estimate.expectedNoShows)} no-shows and up to {number.format(estimate.potentialOffers)} offers.</p>
          <ol>
            <li>Expected no-shows = venue capacity × no-show rate.</li>
            <li>Potential offers = the smaller of expected no-shows and people waiting.</li>
            <li>Recovered attendees = offers × acceptance rate × attendance after acceptance.</li>
            <li>Projected attendance = capacity − expected no-shows + recovered attendees.</li>
            <li>Projected occupancy = projected attendance ÷ capacity × 100.</li>
          </ol>
        </details>
      </div>
    </div>
  )
}
