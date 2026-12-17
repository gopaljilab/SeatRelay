# Changelog

## 2026-12-15 — Local pilot rehearsal

- Show synchronized capacity, waitlist, recovery and check-in totals on the organizer’s event activity page.
- Show an offer countdown and link email previews directly to the attendee’s event offer.
- Queue seat-offer and event-cancellation email previews in the local Amplify database and capture them in Mailpit.

## 2026-12-15 — Organizer and attendee roles

- Reserve new attendee bookings for guests when the caller manages the event. Enforce the rule in the database and link staff directly to the organizer tools from the public event page.
- Show role-appropriate navigation. The same account can manage one organization’s events and attend events elsewhere.

## 2026-12-15 — Landing redesign and submission packet

- Refine the sticky navigation, hero, numbered simulator, problem section, feature cards, FAQ and footer in both themes.
- Replace the scrolling walkthrough cards with keyboard-operable tabs and expand the organizer preview with sample metrics, an occupancy chart and recent allocation activity.
- Model waitlist offer acceptance and attendance after acceptance in the impact calculator.
- Prepare the local demo script, Builder Center article, cost report and Amplify skill evidence.

## 2026-12-15 — Phase 8 local polish

- Show the next confirmed event, current waitlists and actionable seat offers in the signed-in attendee overview.
- Link accepted offers to the correct QR ticket. Keep keyboard focus on the QR visibility control and route resolved offer notifications to registration history.
- Connect organization setup to event creation. Add direct event list links to scoped seat activity and QR check-in.
- Add an expandable mobile workspace menu and cover the organizer-to-attendee journey in Playwright.
- Apply the clean-image QR fallback to live camera frames when finder-pattern decoding fails.

## 2026-12-15 — Phase 7

- Restrict production script execution and resource origins, and protect generated test artifacts on the development server.
- Fix keyboard focus on mobile navigation and page changes. Add automated accessibility checks for landing, organizer and QR flows.
- Defer the seat simulator’s animation code until interaction and check JavaScript build budgets.
- Restore failed route loads with a reload action, surface unavailable data after the Amplify transport finishes retrying, and retry the local worker through backend outages.
- Exercise concurrent registration retries with a capacity edit, camera-denial fallbacks and data-preserving backend recovery.

## 2026-12-15 — Phase 6

- Add organization-scoped reports for recorded occupancy, seat recovery and waitlist conversion from live PostgreSQL data.
- Forecast upcoming attendance from check-in history or a clearly labeled adjustable assumption.
- Show live analytics in the signed-in organizer overview and retain a public sample workspace.

## 2026-12-15 — Phase 5

- Issue one private QR ticket per confirmed registration and backfill existing confirmed registrations on published events.
- Add attendee digital tickets and organizer check-in through camera, QR image, and manual entry.
- Enforce event-scoped check-in and preserve the original admission timestamp on simultaneous scans and replays.
- Revoke canceled tickets and preserve recorded attendance when an event is canceled.

## 2026-12-15 — Phase 4

- Added transactional registration, FIFO waitlists, cancellation and 15-minute seat offers.
- Added private attendee offer notifications, account-scoped seat views and organizer activity summaries.
- Added a local expiry worker and verified capacity limits, race handling, and access controls.

## 2026-12-15 — Phase 3

- Added organization-scoped event drafting, editing, publishing and cancellation.
- Added filtered public discovery and event details backed by published records.
- Enforced event permissions, state transitions and scheduling rules in PostgreSQL.
- Added live Data API access tests and desktop/mobile Playwright event lifecycle coverage.

## 2026-12-14 — Phase 2

- Added Amplify-managed email verification, sign-in, sign-out and profile editing.
- Added organization creation and owner-managed team membership by account ID.
- Applied two local migrations for profiles, organizations, and memberships and generated the TypeScript schema.
- Added live Gen 3 Data API isolation checks and Playwright coverage for accounts and team settings.

## 2026-12-14 — Phase 0 and Phase 1

- Bootstrapped the strict React, Vite and Amplify Gen 3 local project.
- Built the responsive landing experience, seat recovery simulator and impact calculator.
- Added sample event discovery and details, role navigation, organizer and attendee dashboard previews, and dashboard response states.
- Documented product scope, data and trust boundaries, the proposed schema and API, and later phase gates.
- Added Vitest coverage for demo calculations and Playwright coverage for the browser workflows.
