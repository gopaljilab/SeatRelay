import { describe, expect, it } from 'vitest'
import { attendanceRate, defaultAttendancePercent, forecastAttendance, ratio } from '../src/features/analytics/attendance-model'

describe('organizer analytics calculations', () => {
  it('distinguishes a missing denominator from zero recorded occupancy or conversion', () => {
    expect(ratio(0, 0)).toBeNull()
    expect(ratio(0, 100)).toBe(0)
    expect(ratio(9, 16)).toBe(0.5625)
  })

  it('uses pooled historical attendance once both sample thresholds are met', () => {
    expect(attendanceRate({ events: 3, confirmed: 20, checkedIn: 13 }, 87))
      .toEqual({ source: 'history', rate: 0.65 })
    expect(attendanceRate({ events: 4, confirmed: 110, checkedIn: 56 }, 0).rate).toBe(56 / 110)
  })

  it('uses the selected assumption when either historical sample threshold is missing', () => {
    expect(attendanceRate({ events: 2, confirmed: 120, checkedIn: 79 }, 25))
      .toEqual({ source: 'assumption', rate: 0.25 })
    expect(attendanceRate({ events: 3, confirmed: 19, checkedIn: 19 }, defaultAttendancePercent))
      .toEqual({ source: 'assumption', rate: 0.7 })
  })

  it('keeps counted admissions and applies the rate to the remaining confirmed seats', () => {
    expect(forecastAttendance({ capacity: 50, confirmed: 20, checkedIn: 6 }, 0.5)).toBe(13)
    expect(forecastAttendance({ capacity: 50, confirmed: 4, checkedIn: 1 }, 0.5)).toBe(3)
    expect(forecastAttendance({ capacity: 50, confirmed: 20, checkedIn: 6 }, 0)).toBe(6)
    expect(forecastAttendance({ capacity: 50, confirmed: 20, checkedIn: 6 }, 1)).toBe(20)
    expect(forecastAttendance({ capacity: 13, confirmed: 20, checkedIn: 6 }, 1)).toBe(13)
    expect(forecastAttendance({ capacity: 100, confirmed: 0, checkedIn: 0 }, 0.7)).toBe(0)
  })
})
