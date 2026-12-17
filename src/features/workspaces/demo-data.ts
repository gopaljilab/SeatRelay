export const demoEvents = [
  { slug: 'bengaluru-dev-meetup', title: 'Bengaluru Developer Meetup', date: 'Sat, 16 Jan 2027', venue: 'Indiranagar, Bengaluru', type: 'Meetup', capacity: 32, registered: 32 },
  { slug: 'campus-build-day', title: 'Campus Build Day', date: 'Sun, 24 Jan 2027', venue: 'Koramangala, Bengaluru', type: 'Hackathon', capacity: 120, registered: 84 },
  { slug: 'design-systems-lab', title: 'Design Systems Lab', date: 'Sat, 6 Feb 2027', venue: 'HSR Layout, Bengaluru', type: 'Workshop', capacity: 40, registered: 26 },
]

export const demoRollup = {
  capacity: 192,
  registrations: 162,
  confirmed: 142,
  waitlisted: 18,
  checkedIn: 27,
  pastEventCapacity: 32,
  recovered: 4,
  activeOffers: 2,
  forecastRate: 0.82,
  upcomingConfirmed: 110,
  offersSent: 7,
}

export const demoTrend = [
  { day: 'Mon', registrations: 25, reserved: 24 },
  { day: 'Tue', registrations: 42, reserved: 41 },
  { day: 'Wed', registrations: 61, reserved: 58 },
  { day: 'Thu', registrations: 108, reserved: 101 },
  { day: 'Fri', registrations: 162, reserved: 144 },
]

export const demoActivity = [
  { action: 'Seat D6 accepted', detail: 'Bengaluru Developer Meetup', time: '12 min ago' },
  { action: 'Seat offer sent', detail: 'Bengaluru Developer Meetup', time: '28 min ago' },
  { action: 'Registration received', detail: 'Campus Build Day', time: '42 min ago' },
]

export const demoOccupancy = [
  { time: '09:00', checkedIn: 0 },
  { time: '09:10', checkedIn: 9 },
  { time: '09:20', checkedIn: 21 },
  { time: '09:30', checkedIn: demoRollup.checkedIn },
].map(({ time, checkedIn }) => ({
  time,
  occupancy: Math.round(checkedIn / demoRollup.pastEventCapacity * 100),
}))
