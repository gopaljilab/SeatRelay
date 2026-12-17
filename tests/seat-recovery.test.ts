import { describe, expect, it } from 'vitest'
import { estimateRecovery, getSeatDemo, nextSeatStage } from '../src/features/landing/seat-recovery'

describe('seat recovery simulation', () => {
  it('releases, holds, reassigns and resets a numbered seat', () => {
    const released = nextSeatStage('booked')
    const offered = nextSeatStage(released)
    const reassigned = nextSeatStage(offered)
    const booked = getSeatDemo('booked')

    expect(booked).toMatchObject({ occupied: 32, waiting: 8, recovered: 3 })
    expect(booked.seats.every(({ status }) => status === 'confirmed' || status === 'recovered')).toBe(true)
    expect(getSeatDemo(released)).toMatchObject({ occupied: 31, waiting: 8, recovered: 3 })
    expect(getSeatDemo(offered)).toMatchObject({ occupied: 32, waiting: 7, recovered: 3 })
    expect(getSeatDemo(offered).seats.find(({ label }) => label === 'D6')?.status).toBe('offered')
    expect(getSeatDemo(reassigned)).toMatchObject({ occupied: 32, waiting: 7, recovered: 4 })
    expect(nextSeatStage(reassigned)).toBe('booked')
  })
})

describe('impact calculator', () => {
  const example = { capacity: 200, noShowRate: 25, waitlist: 80, acceptanceRate: 80, attendanceRate: 75 }

  it('accounts for both acceptance and attendance', () => {
    expect(estimateRecovery(example)).toEqual({
      expectedNoShows: 50, potentialOffers: 50, recoveredAttendees: 30, projectedAttendance: 180, occupancy: 90,
    })
  })

  it('limits recovery to available waitlisted people', () => {
    expect(estimateRecovery({ ...example, waitlist: 10 })).toMatchObject({ potentialOffers: 10, recoveredAttendees: 6, occupancy: 78 })
  })

  it('handles no forecasted no-shows and a full no-show estimate', () => {
    expect(estimateRecovery({ ...example, noShowRate: 0 }).occupancy).toBe(100)
    expect(estimateRecovery({ ...example, noShowRate: 100, waitlist: 0 }).occupancy).toBe(0)
    expect(estimateRecovery({ ...example, capacity: 0 })).toMatchObject({ projectedAttendance: 0, occupancy: 0 })
  })

  it('keeps fractional expectations through the full calculation', () => {
    const estimate = estimateRecovery({ ...example, capacity: 3, noShowRate: 10.5 })
    expect(estimate.potentialOffers).toBeCloseTo(0.315)
    expect(estimate.occupancy).toBeCloseTo(95.8)
  })
})
