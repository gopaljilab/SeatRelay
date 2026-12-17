# SeatRelay

SeatRelay helps event organizers fill seats freed by cancellations through FIFO waitlists, timed offers and QR check-in. It is designed for capacity-constrained events in Bengaluru. The project was built for AWS Amplify Your Ideas in **#commercial-potential**. [Submission packet](docs/submission/README.md)

## Run locally

Requires Node.js 22.12+, npm, Docker Desktop, and an AWS CLI with `aws amplifygen3 local`. Use the official Gen 3 command from the checkout so Vite receives the backend URL and publishable key and Amplify trusts the Vite origin.

```bash
npm ci
aws amplifygen3 local run
```

Open the frontend URL printed by the CLI. `aws amplifygen3 local status` reports the gateway, console and Mailpit URLs. `aws amplifygen3 local stop` stops the backend and preserves its local data. See [AWS setup](docs/AWS_SETUP.md) for environment details.

In a second terminal, start the offer-expiry worker so the queue advances even when nobody is browsing.

```bash
npm run local:seat-worker
```

The local mail worker captures seat-offer and event-cancellation email previews in Mailpit. [Run the mail preview worker](docs/AWS_SETUP.md#preview-event-email-locally)

## Explore the preview

- `/` has an interactive seat map and impact calculator.
- `/events` lists upcoming published events with title, city, and category filters. `/demo/events` holds the sample Bengaluru events.
- `/organizer/preview` shows sample capacity, registrations, offers and check-ins.
- `/attendee` shows your next event, current waitlists and actionable offers when you sign in. Signed-out visitors see sample data.
- Use the dashboard's **Preview data** control to exercise populated, empty and error responses.

Sign up at `/sign-up` and open the verification email in the Mailpit URL reported by `aws amplifygen3 local status`. After signing in, `/account` lets you edit your profile and copy your account ID. `/organizer/settings` lets you create an organization and add existing SeatRelay accounts by ID. Owners can assign team roles and remove access.

At `/organizer/events`, an owner or delegated organizer can select an organization, save a draft, edit it, and publish or cancel it. Open **Seat activity** from the event list to see confirmed registrations, waiting attendees, active offers and recent activity. Open **check-in** from a published event to load its scanner.

Open `/organizer/analytics` for live organization reports. The signed-in organizer overview also opens this report. It covers occupancy, recovered seats, waitlist conversion and upcoming attendance. Forecasts show their historical inputs or let organizers adjust the default 70% assumption when history is sparse. [Metric definitions](docs/API_CONTRACTS.md#metric-definitions)

Register on a published event’s detail page. If the event is full, SeatRelay adds you to its FIFO waitlist. A released seat goes to the next attendee for up to 15 minutes, capped by the event’s confirmation deadline. `/attendee/events`, `/attendee/offers` and `/attendee/notifications` show your registrations, offers and seat alerts.

One account can attend events and manage events for organizations it owns or helps organize. For an event you manage, the public event page links back to the organizer tools. New attendee bookings at that event are reserved for guests. Your account can still register for events you do not manage.

Confirmed attendees can open their QR ticket at `/attendee/tickets`. At `/organizer/check-in`, the event’s organization owner or delegated organizer can scan with the camera, open a QR image, or enter the ticket code. A successful scan records one admission. Rescans show the original check-in time and leave the count unchanged.

## Verify

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:bundle
npx playwright install chromium
npm run test:e2e
```

Playwright defaults to a loopback Vite production preview for frontend-only tests. With the official stack running, use its printed frontend URL for the authenticated browser tests.

```bash
npm run test:local
SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e
```

These local tests create uniquely named disposable accounts and organizations, then remove the fixtures they created. Use the actual port printed by `local run` if it differs.

## Project documentation

[Product requirements](docs/PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Database schema and ER diagram](docs/DATABASE_SCHEMA.md) · [API contracts](docs/API_CONTRACTS.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Security](docs/SECURITY.md) · [Roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Testing](docs/TESTING_STRATEGY.md) · [AWS setup](docs/AWS_SETUP.md) · [Cost tracker](docs/AWS_COST_TRACKER.md) · [Decision log](docs/DECISION_LOG.md) · [Changelog](docs/CHANGELOG.md) · [Hackathon evidence](docs/HACKATHON_EVIDENCE.md)
