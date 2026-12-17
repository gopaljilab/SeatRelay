# Architecture

## Runtime boundary

```mermaid
flowchart LR
    A[Attendee or organizer] --> B[React and Vite SPA]
    B --> C[Amplify Gen 3 Auth]
    B --> D[Amplify Gen 3 Data API]
    D --> E[(PostgreSQL and RLS)]
    D --> F[Seat, check-in and analytics RPCs]
    F --> E
    G[Local offer worker] --> E
```

| Area | Phase 6 foundation | Planned |
| --- | --- | --- |
| Browser | Verified Amplify Auth, organization events, attendee seats and QR tickets, organizer check-in and analytics. TanStack Query refetches organizer metrics and attendee status. | Test recovery, accessibility and performance before the pilot. |
| Local backend | CLI-managed PostgreSQL, Auth, Data API and Mailpit. The local worker runs offer reconciliation every five seconds. | Hosted scheduling, subject to cloud access and deployment approval. |
| Data API | Gen 3 RPCs issue tickets and serialize registration, capacity, and check-in. An invoker RPC aggregates organization metrics in one database statement under existing RLS. | Verify performance and failure recovery at pilot volumes. |
| Hosting | Vite builds static files into `dist`. Gen 3 SPA fallback handles deep links in a future hosted build. | Sydney is the intended deployment region subject to account and regional availability. |

The browser calls typed Gen 3 RPCs with the attendee’s authenticated session. The public RPCs delegate to narrowly scoped private functions. A privileged function derives the actor from `auth.uid()` and checks offer ownership before updating reservation state. Browser roles have read-only grants on allocation tables. A separate scheduler entry point is private to the database administrator used by the local worker. [Amplify RPC guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api-rpc.html)

## Capacity and consistency design

Every capacity-changing command locks the event row first. Within that lock, confirmed registrations and active offers count against capacity. Queue IDs are assigned in order of successful waitlist joins under the same lock, and the lowest waiting ID receives the next offer. One registration per attendee per event and one offer per queue entry make repeated requests safe. Offers hold their seats for the configured window (default 15 minutes) and end by the event confirmation deadline. Acceptance checks database time after obtaining the lock.

Cancellation, decline, and expiration reconcile the queue in the same transaction. Notifications and allocation history commit with the changes. Event cancellation revokes outstanding offers and closes registrations. Capacity edits that would undercut existing reservations are rejected. The loopback worker processes idle queues and skips event rows held by another transaction. Hosted scheduling is a separate integration. [Amplify PostgreSQL scheduling guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-postgres.html)

An attendee retrieves their code through an authenticated RPC and renders the QR in their browser. The organizer browser decodes the QR locally and sends its opaque value with the selected event ID to the Data API. The check-in transaction locks that event row, verifies scope and ticket status, and creates at most one admission. Whole-event cancellation retains admission history.

Organizer analytics uses one PostgreSQL snapshot per request. The explicit organization guard runs before aggregation, and existing RLS still applies to events, seats, offers and admissions. The RPC sends aggregate history and upcoming counts so the browser can show the calculation and update a fallback forecast without writing data. [Metric definitions](API_CONTRACTS.md#metric-definitions)

## Source layout and standards

- `src/app/` holds providers and route composition. `src/components/` holds shared navigation and UI. `src/styles/` holds theme and layout primitives.
- `src/features/` groups the landing page, role workspaces, authentication and organization membership. `src/lib/` holds the Gen 3 client and generated schema types. `src/pages/` holds cross-feature route screens.
- `migrations/` holds reviewed SQL. `tests/` separates pure Vitest coverage, live Data API checks and Playwright workflows.
- Keep strict TypeScript, validate external inputs and use feature-level errors at user interaction points. Emit structured, redacted command logs when server workflows are implemented.
