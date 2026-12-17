# Testing strategy

| Layer | Current verification |
| --- | --- |
| Static | `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:bundle`, `npm audit` |
| Unit | Vitest checks simulation, the impact calculator, time zones, schedules, ratio denominators, attendance sample thresholds and forecast bounds. |
| Browser | Playwright tests keyboard navigation, axe rules, production resource policy, deferred animation, reload after a route module fails, and theme changes with blocked storage. With local Amplify it also checks recovery after a failed Data API request, local account and event flows, QR check-in with a denied camera, and organizer analytics. |
| Local Amplify | `npm run test:local` tests the Data API as owners, organizers, members, attendees and anonymous callers. It covers tenant isolation, capacity and queue consistency, QR replay and cancellation races, report aggregation, and organizer role revocation. One scenario races 24 registration writes and retries against a capacity change. |

The connected Playwright journey starts from the landing page, creates an organization and event, fills its only seat, promotes a waitlisted attendee after cancellation, opens their QR ticket and checks in exactly once. It also checks the organizer report, a different tenant’s access to the activity URL, the resolved notification and keyboard navigation. The suite runs in desktop Chromium and Pixel 7 emulation.

Landing checks exercise the seat simulation and reset, walkthrough tab keyboard controls and direct links, calculator validation and updated assumptions, the preloader, vertical chart reveals, and reduced motion. The layout reflow check covers 280, 360, 390, 768, 1024 and 1440 CSS pixels.

Playwright uses `npx playwright install chromium` on a fresh development machine. A successful bundle build verifies TypeScript and frontend build artifacts. It is only one part of deployment readiness.

With the official stack running, set `SEATRELAY_TEST_URL` to the frontend URL printed by `local run`. Local integration and authenticated browser tests create disposable accounts and uniquely named organization fixtures and clean them up by key. They require the local publishable key and loopback services. The RLS checks use signed-in SDK clients. Privileged SQL verifies the schema, expires a disposable offer, ages fixture events for historical analytics, and cleans up the fixtures. The suite invokes the same worker used for idle queues.

## Performance and recovery

Run `npm run test:bundle` after the production build. It checks the 475 kB initial JavaScript entry budget and the 500 kB maximum per chunk. The seat simulator loads Motion only after an interaction. Integration test timings describe the local loopback environment.

For a local restart drill, use `aws amplifygen3 local stop` followed by `aws amplifygen3 local run`. Start the worker while the gateway is down to verify its retry behavior. After startup, check health, persisted fixture state and exactly one offer for the next eligible attendee. The restart keeps the database volume.

Record observed results in [Hackathon evidence](HACKATHON_EVIDENCE.md). Use synthetic events and identities for testing. Keep temporary test data and raw logs out of source control.
