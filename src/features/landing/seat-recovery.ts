export type SeatStage = 'booked' | 'released' | 'offered' | 'reassigned'
type SeatStatus = 'confirmed' | 'available' | 'offered' | 'recovered'

const demoRows = ['A', 'B', 'C', 'D']
const seatsPerRow = 8
export const demoCapacity = demoRows.length * seatsPerRow
export const demoSeatToRelease = 'D6'
const initialWaitlist = 8
const previouslyRecovered = new Set(['B3', 'B4', 'C3'])
const demoSeatStatus: Record<SeatStage, SeatStatus> = {
  booked: 'confirmed', released: 'available', offered: 'offered', reassigned: 'recovered',
}
const nextStage: Record<SeatStage, SeatStage> = {
  booked: 'released', released: 'offered', offered: 'reassigned', reassigned: 'booked',
}

export function getSeatDemo(stage: SeatStage) {
  const seats = demoRows.flatMap((row) => Array.from({ length: seatsPerRow }, (_, index) => {
    const label = `${row}${index + 1}`
    const status = label === demoSeatToRelease ? demoSeatStatus[stage]
      : previouslyRecovered.has(label) ? 'recovered' : 'confirmed'
    return { label, status }
  }))

  return {
    seats,
    occupied: seats.filter(({ status }) => status !== 'available').length,
    waiting: initialWaitlist - Number(stage === 'offered' || stage === 'reassigned'),
    recovered: seats.filter(({ status }) => status === 'recovered').length,
  }
}

export function nextSeatStage(stage: SeatStage): SeatStage {
  return nextStage[stage]
}

export type ImpactInputs = {
  capacity: number
  noShowRate: number
  waitlist: number
  acceptanceRate: number
  attendanceRate: number
}

export function estimateRecovery({ capacity, noShowRate, waitlist, acceptanceRate, attendanceRate }: ImpactInputs) {
  const expectedNoShows = capacity * noShowRate / 100
  const potentialOffers = Math.min(expectedNoShows, waitlist)
  const recoveredAttendees = potentialOffers * acceptanceRate / 100 * attendanceRate / 100
  const projectedAttendance = Math.min(capacity, (capacity - expectedNoShows) + recoveredAttendees)
  return {
    expectedNoShows,
    potentialOffers,
    recoveredAttendees,
    projectedAttendance,
    occupancy: capacity > 0 ? projectedAttendance / capacity * 100 : 0,
  }
}
