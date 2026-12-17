import {
  Armchair, Bell, CalendarDays, ChartNoAxesCombined, ListOrdered,
  QrCode, Settings, Ticket, type LucideIcon,
} from 'lucide-react'

export type Role = 'organizer' | 'attendee'

export type WorkspacePage = {
  path: string
  title: string
  icon: LucideIcon
}

export const workspacePages: Record<Role, WorkspacePage[]> = {
  organizer: [
    { path: 'events', title: 'Events', icon: CalendarDays },
    { path: 'analytics', title: 'Event analytics', icon: ChartNoAxesCombined },
    { path: 'check-in', title: 'QR check-in', icon: QrCode },
    { path: 'settings', title: 'Organization settings', icon: Settings },
  ],
  attendee: [
    { path: 'events', title: 'My events', icon: CalendarDays },
    { path: 'waitlist', title: 'Waiting-list status', icon: ListOrdered },
    { path: 'offers', title: 'Seat offers', icon: Armchair },
    { path: 'tickets', title: 'Digital tickets', icon: Ticket },
    { path: 'notifications', title: 'Notifications', icon: Bell },
    { path: 'settings', title: 'Account settings', icon: Settings },
  ],
}
