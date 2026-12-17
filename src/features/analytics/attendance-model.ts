export const defaultAttendancePercent = 70
export const minimumHistoryEvents = 3
export const minimumHistoryConfirmations = 20

export function ratio(numerator: number, denominator: number) {
  return denominator > 0 ? numerator / denominator : null
}

export function attendanceRate(history: { events: number; confirmed: number; checkedIn: number }, assumedPercent: number) {
  if (history.events >= minimumHistoryEvents && history.confirmed >= minimumHistoryConfirmations) {
    return { source: 'history', rate: history.checkedIn / history.confirmed } as const
  }
  return { source: 'assumption', rate: assumedPercent / 100 } as const
}

export function forecastAttendance(seats: { capacity: number; confirmed: number; checkedIn: number }, rate: number) {
  const limit = Math.min(seats.capacity, seats.confirmed)
  const observed = Math.min(seats.checkedIn, limit)
  const estimate = observed + (limit - observed) * rate
  return Math.round(Math.min(limit, Math.max(observed, estimate)))
}
