![SeatRelay — Turn cancellations into full seats. FIFO Waitlist, Timed Offers, and QR Check-in.](docs/assets/readme-banner.jpg)

# SeatRelay — Product, Architecture and Build Document

Updated 17 December 2026 (verified against commit `c1e7a31`). Built for the **AWS Amplify Your Ideas Competition** in **`#commercial-potential`**. Covers the problem, our solution, product scope, architecture, data model, calculation rules, security model, local setup, verified test results, demo scenario, honest judge Q&A, launch blockers, and roadmap.

**Current readiness:**

- **Local demo:** **READY** — lint, typecheck, unit tests, production build, bundle budget, 34/34 Amplify integration tests, 48/50 connected Playwright tests (only the 2 preview-only CSP checks skipped), and a full 4-user Mailpit + idle-worker rehearsal pass on desktop and mobile.
- **Public launch:** **NOT READY** — AWS Amplify Gen 3 cloud subscription access, a hosted deployment, a hosted offer-expiry scheduler, real-inbox email delivery, and physical-device QR camera verification remain open (see Section 13).

---

## 1. The Problem, Our Solution and Expected Impact

### The problem

Popular meetups, college hackathons, workshops, and conferences routinely "sell out" and still open with empty chairs. Organizers manage cancellations and waitlists across spreadsheets, WhatsApp messages, and manual DMs — often too late to fill a seat before doors open.

**Who lives with this:** small organizer teams running recurring, capacity-constrained community and developer events (starting with Bengaluru tech meetups, hackathons, workshops, and conferences).

**How it is handled today:** registrations close when capacity is reached, waitlists sit in static sheets or group chats, cancellations trickle in by email or chat, and organizers manually message the next person hoping they reply in time. Check-in happens on printed lists or ad-hoc forms.

**What it costs:** empty seats despite unmet demand, wasted venue and catering capacity, disappointed attendees stuck on dead waitlists, and repetitive manual triage for volunteer organizers right before an event starts.

**What makes it hard:** concurrent registrations can overbook the final seat, unaccepted waitlist holds can deadlock capacity if nobody clears them, copied QR codes can be scanned twice, and organizers need clear separation between confirmed seats, held offers, recovered seats, and actual door check-ins.

**Boundaries:** one account holds at most one registration per event; organizers cannot reserve guest seats on events they manage; no automated overbooking guesses or invented attendance counts; demo/sample numbers stay explicitly labeled and separate from live records.

### Our solution: SeatRelay

SeatRelay is a transactional event capacity, FIFO waitlist, timed-offer, and QR check-in platform built on React, Vite, TypeScript, and AWS Amplify Gen 3 (PostgreSQL, Row Level Security, Auth, and Data API). It connects three workflows that organizers normally handle separately:

- **Publish and enforce capacity:** create private drafts, set a venue limit, named IANA time zone, and schedule deadlines, then publish to public discovery.
- **Recover cancellations automatically:** when a confirmed attendee cancels (or an offer expires), SeatRelay holds the freed seat for the next eligible attendee in FIFO order for up to 15 minutes (capped by the event's confirmation deadline) and queues a notification.
- **Admit once and report honestly:** accepting an offer issues a single opaque QR ticket. Authorized staff redeem it once at the door and inspect live occupancy, waitlist conversion, recovered seats, and explainable forecasts.

**The differentiator:** one event-row-locked PostgreSQL transaction model connects registration, FIFO waitlist promotion, offer expiry, ticket revocation, and replay-safe QR admission. Flow: **Publish with real limits → Recover cancellations in order → Admit once and measure occupancy.**

**Design principles:**

- **Database enforces invariants, never the browser:** capacity limits, FIFO queue order, deadline cutoffs, ticket validity, and tenant permissions live inside PostgreSQL constraints, RLS policies, and trusted RPCs.
- **Single source of truth for seats:** confirmed registrations and unexpired active offers both count against capacity under an event row lock.
- **Zero fabricated controls or fake metrics:** sample galleries (`/demo/events`), the organizer preview (`/organizer/preview`), the landing simulator, and the impact calculator are clearly labeled as illustrative. Features not backed by the schema (cover uploads, unlisted visibility, registration pause/resume, email team invites, configurable offer duration, multi-device session revocation, CSV export) are disclosed rather than simulated.
- **Least-privilege privacy:** browser roles never hold direct write grants on allocation, ticket, check-in, or mail-queue tables. QR codes are opaque HMAC tokens with no attendee PII.

### Expected impact

The outcomes below are **pilot hypotheses** to validate with real Bengaluru organizers, not measured customer results:

- **Fewer empty chairs from late cancellations:** released seats move immediately to the next person waiting instead of waiting for manual outreach.
- **Less pre-event organizer triage:** FIFO ordering, timed holds, expiry sweeps, and single-scan check-in replace spreadsheet juggling.
- **Fairer access for attendees:** waitlisted guests receive a visible queue position, clear countdown timer, and verified acceptance flow.
- **Honest attendance planning:** separating confirmed seats, recovered seats, recorded check-ins, and 24-hour settled occupancy gives organizers real baselines for future venue sizing.

**How impact will be measured in a pilot:** compare actual recorded check-in rate and no-show rate against comparable prior events from the same organizer, track the share of recovered seats that actually check in, and measure median time from cancellation to offer acceptance. Keep the landing impact calculator labeled strictly as a scenario model.

---

## 2. Product Scope and Route Map

### Routes implemented

| Area | Route | Access & purpose |
| --- | --- | --- |
| Public & demo | `/` | Marketing landing page, interactive 32-seat recovery simulator, attendance gap visual, workflow walkthrough, sample dashboard chart, and editable impact calculator |
| Public & demo | `/events`, `/events/:id` | Live upcoming published event discovery (title, city, category filters + pagination) and event details with live registration/waitlist |
| Public & demo | `/demo/events`, `/demo/events/:slug` | Bundled sample Bengaluru event catalog (clearly labeled illustrative) |
| Public & demo | `/about`, `/privacy`, `/terms` | Static informational pages |
| Auth & account | `/sign-in`, `/sign-up`, `/account` | Amplify Auth email/password sign-in, sign-up with required email verification, profile display name, copyable account ID, theme preference, and current-session sign-out |
| Organizer | `/organizer/preview` | Sample organizer workspace with selectable populated/empty/error preview states |
| Organizer | `/organizer/events` | Organization selector, current-page status tabs (`All`, `Published`, `Drafts`, `Canceled`) and search, cover-art card grid, pagination, empty state |
| Organizer | `/organizer/events/new` | 4-step wizard (`Basics`, `Schedule`, `Registration`, `Review`) with all fieldsets mounted, live sticky attendee preview, Expand preview modal, and unsaved-changes guard |
| Organizer | `/organizer/events/:id/edit` | Event hero, wizard editor with optimistic `revision` conflict handling, publish/save/cancel controls (with inline confirmation), and live `<AllocationSummary />` |
| Organizer | `/organizer/events/:id/activity` | Live event allocation counts, capacity slots/bar, check-in progress, and recent event-timezone activity |
| Organizer | `/organizer/check-in` | Event-scoped QR admission via camera scanner, QR image upload, or manual ticket code entry |
| Organizer | `/organizer/analytics` | Organization-wide 90-day cohort metrics, recorded occupancy, waitlist conversion funnel, and adjustable forecast assumption |
| Organizer | `/organizer/settings` | Create/rename organizations, switch workspaces, add existing accounts by SeatRelay account ID, manage `member` / `organizer` roles, remove access |
| Attendee | `/attendee` | Attendee overview: next confirmed event, waitlist count, and active offer indicator |
| Attendee | `/attendee/events` | Attendee's confirmed, waitlisted, canceled, and expired registrations |
| Attendee | `/attendee/waitlist` | Current FIFO queue positions |
| Attendee | `/attendee/offers` | Active timed offers with server-derived countdown, accept, and decline actions |
| Attendee | `/attendee/tickets` | Digital ticket list, on-demand opaque QR rendering, and manual ticket code |
| Attendee | `/attendee/notifications` | Offer alerts linked to active offers |
| Attendee | `/attendee/settings` | Personal profile, appearance (`light` / `dark` / `system`), and current session controls |

### Must-have (implemented locally)

- Verified email/password accounts, private profiles, and owner-managed multi-tenant organizations (`owner`, `organizer`, `member`).
- Tenant-scoped event drafts, optimistic concurrency (`revision`), named IANA timezone validation (with DST ambiguity rejection), publishing, editing, permanent cancellation, and public filtered discovery.
- Atomic seat registration, duplicate suppression, FIFO waitlist ordering, timed seat offers, cancellation/decline/expiry promotion, staff self-registration restriction, and idle-queue reconciliation worker.
- Opaque HMAC QR ticket issuance on confirmation, owner-only code retrieval, event-scoped single-scan check-in across camera/image/manual input, and replay receipts.
- Organization analytics RPC with cohort bounds, separated occupancy/recovery denominators, and explainable fallback forecasting.
- Local Mailpit preview pipeline for auth verification, seat offers, and event cancellations.
- Responsive UI (`320px`–`1440px+`), light/dark/system themes, keyboard navigation, reduced-motion handling, CSP headers in production builds, and JS bundle budgets.

### Deferred / do not build in the initial MVP

- Automated overbooking, machine-learning no-show prediction, or paid ticket checkout/refunds.
- Platform-wide super-admin console, organization ownership transfer, or organization deletion.
- Assigned numbered seating maps in the live backend (live events use general-admission capacity counts; the 32-seat map on `/` and `/organizer/preview` is illustrative).
- Optional reference-kit enhancements tracked in Section 13 (cover uploads, unlisted visibility, pause/resume, configurable offer duration, email invites, multi-device session revocation, CSV export).

---

## 3. Run Locally

### Prerequisites

- **Node.js** `22.12+` (verified on `v22.23.4`) and **npm** (verified on `10.9.9`)
- **Docker Desktop** running (verified on `29.8.2`)
- **AWS CLI** with `aws amplifygen3 local` support (verified on `2.43.7`)

### Start the full local stack

```bash
npm ci
aws amplifygen3 local run
```

Use the exact loopback frontend URL printed by `local run` (for example `http://localhost:5174`). The CLI injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`, applies ordered SQL migrations, starts Postgres + Data API + Auth + Mailpit, and trusts the Vite origin.

Check stack health, console, and Mailpit URLs in a second terminal:

```bash
aws amplifygen3 local status
aws amplifygen3 local db query 'select 1 as ready'
aws amplifygen3 local migration list
```

### Start background workers (optional, recommended for rehearsal)

Terminal 2 — expire due offers and confirmation deadlines every 5 seconds even while nobody is browsing:

```bash
npm run local:seat-worker
```

Terminal 3 — deliver queued seat-offer and event-cancellation email previews to local Mailpit (replace with the printed frontend URL):

```bash
SEATRELAY_LOCAL_APP_URL=http://localhost:5174 npm run local:mail-worker
```

Both workers also accept `-- --once` for single-pass verification. `local:mail-worker` accepts `-- --once --event=<uuid>` to scope a rehearsal. Stop the backend cleanly with `aws amplifygen3 local stop` (preserves the local database volume).

### Run checks and test suites

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:bundle
npx playwright install chromium

# Frontend-only production preview E2E (skips 14 Amplify-dependent cases)
npm run test:e2e

# With aws amplifygen3 local run active:
npm run test:local
SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e
```

---

## 4. Architecture and Seat-Recovery Workflow

### Runtime boundary

```mermaid
flowchart LR
    A["Attendee or Organizer"] --> B["React 19 + Vite SPA (TypeScript)"]
    B --> C["Amplify Gen 3 Auth (email + verification)"]
    B --> D["Amplify Gen 3 Data API (PostgREST + RPC)"]
    D --> E[("PostgreSQL + Row Level Security")]
    D --> F["Seat, Ticket, Check-In & Analytics RPCs"]
    F --> E
    G["Local offer-expiry worker (5s loop)"] --> E
    H["Local Mailpit mail worker (5s loop)"] --> E
    H --> I["Mailpit (local email preview)"]
```

### Stack & runtime summary

| Layer | Technology / implementation | Hosted status |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind v4, TanStack Query, React Hook Form + Zod v4, `@js-temporal/polyfill`, Recharts, `qrcode`, `@zxing/browser`, Lucide, Framer Motion / GSAP (deferred on landing) | Static `dist/` build ready; SPA fallback configured in `amplify.jsonc` |
| Auth | `@aws-amplifygen3/auth-js` email/password with required email verification | Local Mailpit verified; hosted email unverified |
| Data & API | `@aws-amplifygen3/backend-client-js`, `db-js`, `postgrest-js`, typed SQL RPCs | Local loopback verified; cloud access pending |
| Background jobs | `scripts/local-seat-worker.mjs` (`sweep_seat_offers()`), `scripts/local-mail-worker.mjs` (`claim_event_mail()` / `finish_event_mail()`) | Loopback-only; hosted scheduler & email provider not yet built |
| Target Region | Asia Pacific (Sydney), `ap-southeast-2` | Conditional on AWS account subscription access |

### Source layout

- `src/app/` — query provider, route composition, focus management, error boundaries.
- `src/components/` — shared layout, theme provider (`light` / `dark` / `system`), UI primitives.
- `src/features/` — `landing`, `auth`, `organizations`, `events`, `registrations`, `tickets`, `analytics`, `workspaces`.
- `src/lib/` — Amplify client wiring, CSP-safe Zod setup, generated `database.types.ts`.
- `src/styles/` — base tokens and responsive layout rules (`events-wizard.css`, `auth.css`, `settings.css`, `organizer-dashboard.css`, `attendee.css` are route-scoped).
- `migrations/` — 11 ordered, forward-only SQL migrations.
- `scripts/` — `check-frontend-budget.mjs`, `local-amplify.mjs`, `local-seat-worker.mjs`, `local-mail-worker.mjs`.
- `tests/` — Vitest unit tests, Amplify Data API RLS/concurrency tests (`tests/integration/`), and Playwright E2E specs (`tests/e2e/`).

### Key transactional flows

- **Registration & promotion:** every capacity-changing command locks the `events` row first (`FOR UPDATE`). Under that lock, confirmed registrations plus active offers consume capacity. Waitlist joins receive monotonic queue IDs; cancellation, decline, or expiry promotes the lowest waiting ID in the same transaction and records both a notification and an allocation log row.
- **Idle-queue expiry:** `local-seat-worker.mjs` calls `seatrelay_private.sweep_seat_offers()` every 5 seconds, expiring due offers and confirmation deadlines even when zero attendee tabs are open, skipping event rows locked by concurrent transactions.
- **QR admission:** the attendee fetches an opaque HMAC code via `my_ticket_code()` and renders the QR locally in the browser. The organizer decodes locally (camera, image file, or manual paste) and calls `record_check_in(event_id, code)`. Under the same event lock, `check_ins.ticket_id` uniqueness guarantees at most one admission; rescans return `already_checked_in` with the original timestamp.
- **Analytics snapshot:** `organizer_analytics(organization_id)` computes the 90-day cohort in one caller-privilege PostgreSQL snapshot under existing RLS. It returns no attendee names, user IDs, or ticket codes.

---

## 5. Data Model (12 Live Tables + Planned Audit Log)

Reserved `auth` and `amplify` schemas belong to Amplify. Auth user IDs are text; organization and event IDs are UUIDs. All event timestamps use `timestamptz`, with `Asia/Kolkata` as the Bengaluru UI default for entry and display.

| Table | Principal fields & constraints | Access policy intent |
| --- | --- | --- |
| `public.profiles` | `user_id` PK (Amplify user), `display_name`, timestamps | Users create, read, and update only their own display name |
| `public.organizations` | `id` PK, immutable `owner_id` FK, unique `(owner_id, slug)`, `name` | Owners and current members read; owners create and rename |
| `public.organization_members` | Composite PK `(organization_id, user_id)`, `role` (`member` \| `organizer`) | Owners manage roster; members read only their own membership |
| `public.events` | `id` PK, immutable `organization_id` FK, schedule/timezone, `capacity`, `status` (`draft` \| `published` \| `canceled`), `revision`, lifecycle timestamps | Public reads limited to `published`; owners and delegated organizers manage |
| `public.event_registrations` | `id` PK, unique `(event_id, attendee_id)`, `status`, timestamps | Attendee and authorized staff read; writes go through `seat_action` |
| `public.waitlist_entries` | Ordered identity `id` PK, unique `registration_id`, `event_id`, `joined_at`, `status` | Attendees read their own entry; event staff read event queue |
| `public.seat_offers` | `id` PK, one offer per `waitlist_entry_id`, `event_id`, `expires_at`, `resolved_at`, `status` | Attendee and authorized staff read; writes via trusted RPCs/worker |
| `public.tickets` | `id` PK, `event_id`, unique `registration_id`, unique `token_digest`, `issued_at`, `revoked_at` | Scoped metadata read; opaque code returned solely via `my_ticket_code` |
| `public.check_ins` | `id` PK, `event_id`, unique `ticket_id`, `checked_in_by`, `checked_in_at` | Attendee and authorized staff read; writes solely via `record_check_in` |
| `public.notifications` | `id` PK, `recipient_id` FK, unique `offer_id`, `created_at` | Recipient reads own offer alerts |
| `public.allocation_logs` | Identity `id` PK, event-scoped `registration_id` FK, `offer_id`, `action`, `actor_id`, `created_at` | Authorized event staff read; triggers append inside the transaction |
| `seatrelay_private.event_mail` | `id` PK, `event_id`, `recipient_id`, optional 1:1 `offer_id`, retry/lease columns | Enqueued by triggers, claimed by loopback mail worker; zero browser grants |
| `seatrelay_private.ticket_signing_key` | 32-byte signing key with RLS enabled | Key storage for opaque HMAC ticket derivation; zero browser grants |
| `audit_logs` *(planned)* | Scoped org admin audit log | Planned; not yet created in migrations |

```mermaid
erDiagram
    PROFILES ||--o{ ORGANIZATIONS : owns
    PROFILES ||--o{ ORGANIZATION_MEMBERS : joins
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    ORGANIZATIONS ||--o{ EVENTS : owns
    EVENTS ||--o{ EVENT_REGISTRATIONS : receives
    PROFILES ||--o{ EVENT_REGISTRATIONS : requests
    EVENT_REGISTRATIONS ||--o| WAITLIST_ENTRIES : queues
    WAITLIST_ENTRIES ||--o{ SEAT_OFFERS : receives
    EVENTS ||--o{ TICKETS : scopes
    EVENT_REGISTRATIONS ||--o| TICKETS : issues
    EVENTS ||--o{ CHECK_INS : scopes
    TICKETS ||--o| CHECK_INS : redeems
    PROFILES ||--o{ NOTIFICATIONS : receives
    EVENTS ||--o{ ALLOCATION_LOGS : records
```

### State transitions

| Entity | Transitions |
| --- | --- |
| Event | `draft` → `published` or `canceled`; `published` → edited (revision bump) or `canceled`; `canceled` is terminal and retained privately |
| Registration | New → `confirmed` (if capacity open) or `waitlisted`; `waitlisted` → `confirmed` (timely accept) or `expired`; `confirmed` / `waitlisted` → `canceled` |
| Waitlist entry | `waiting` → `offered` → `fulfilled` on accept; closed on cancel, decline, or expiry |
| Seat offer | `active` → `accepted`, `declined`, `expired`, or `revoked` (terminal states immutable) |
| Digital ticket | Issued at confirmation: `ready` → `checked_in` on first valid scan, or `revoked` on registration/event cancellation (event cancellation preserves prior check-ins) |

---

## 6. Calculation and Allocation Rules

- **Capacity invariant:** `confirmed_registrations + unexpired_active_offers <= event.capacity`. Capacity edits below active commitments are rejected by PostgreSQL.
- **Schedule validation:** `registration_closes_at <= confirmation_deadline < starts_at`, parsed strictly in a named IANA time zone with DST disambiguation rejected (`Temporal`). Publishing or editing a published schedule requires `registration_closes_at` to be in the future.
- **Offer window:** `min(now() + 15 minutes, event.confirmation_deadline)`.
- **Staff restriction:** owners and delegated `organizer` members of an event's organization receive `event_staff` instead of registering as guests for that event. Ordinary `member` accounts and staff from other organizations can register normally.
- **Recorded occupancy:** `settled_check_ins / settled_capacity` across published events that started at least 24 hours ago (weighted by capacity; hidden when none qualify).
- **Waitlist conversion:** `accepted_offers / waitlist_joins` across the 90-day past/future cohort (lifetime acceptances retained even if later canceled; admissions from accepted offers tracked separately).
- **Forecast check-ins (upcoming events):** `observed_check_ins + round(remaining_confirmations * attendance_rate)`, capped by confirmations and capacity. Uses the historical attendance rate when at least **3 eligible settled events** and **20 confirmations** exist (events started ≥ 24 hours ago with ≥ 1 check-in); otherwise uses an adjustable session assumption defaulting to **70%**.
- **Public impact calculator (illustrative):** assumes a full event. `expected_no_shows = capacity × no_show_rate`, `potential_offers = min(expected_no_shows, waitlist)`, `recovered = potential_offers × acceptance_rate × attendance_after_accept`, `projected_attendance = capacity − expected_no_shows + recovered`.

Full metric definitions live in [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md#metric-definitions).

---

## 7. API and RPC Contracts

| Interface | Access & contract |
| --- | --- |
| Amplify Auth | Email/password sign-up with required email verification before sign-in; SDK session persistence and sign-out |
| `profiles`, `organizations`, `organization_members` | PostgREST tables with strict RLS; owner-derived inserts and column-level update grants so ownership/identity/tenant IDs cannot be spoofed |
| `events` | Public selects limited to published columns; managed reads/writes scoped to owners and organizers with `revision` check for optimistic concurrency |
| `seat_action(p_event_id, p_action, p_offer_id?)` | Authenticated RPC supporting `register`, `cancel`, `accept_offer`, `decline_offer`; returns status strings such as `confirmed`, `waitlisted`, `canceled`, `event_staff`, `registration_closed`, `offer_unavailable`, or `expired` |
| `can_manage_event(p_event_id)` | Read-only check returning `true` for owners and delegated organizers of the event |
| `my_seats(p_event_id?)` | Caller-only registrations, FIFO queue position, active offer ID, and offer deadline |
| `event_allocation_snapshot(p_event_id)` | Staff-only single-statement snapshot of capacity, confirmed, held, unreserved, waiting, recovered, checked-in, and recent activity |
| `my_tickets()` | Caller-only ticket metadata (`ready`, `checked_in`, `revoked`) and check-in timestamp |
| `my_ticket_code(p_ticket_id)` | Returns the opaque code strictly to the owner of a `ready` ticket |
| `record_check_in(p_event_id, p_code)` | Staff-only redemption returning `checked_in`, `already_checked_in` (with original receipt), `forbidden`, `invalid_ticket`, `revoked_ticket`, or `event_unavailable` |
| `organizer_analytics(p_organization_id)` | Caller-privilege aggregate report (`42501` for non-staff); no PII or ticket codes |
| Private worker functions | `seatrelay_private.sweep_seat_offers()`, `claim_event_mail()`, `finish_event_mail()` — admin-only, zero browser execute grants |

---

## 8. Security Model

- **Row Level Security everywhere:** policy checks use `(select auth.uid())`, leading FK indexes, and composite `(event_id, registration_id)` / `(event_id, ticket_id)` foreign keys so cross-event references are structurally impossible.
- **No recursive RLS traps:** `seatrelay_private.owns_organization(uuid)` runs with an empty `search_path` outside the exposed Data API schema.
- **Opaque tamper-resistant tickets:** HMAC derived from a ticket UUID and a 32-byte key in `seatrelay_private.ticket_signing_key`; `public.tickets` stores only a SHA-256 digest.
- **Browser hardening:** production builds embed a Content Security Policy allowing scripts/fonts from the app origin and requests only to the configured backend URL or local loopback gateway. Zod runs without runtime code generation. Local servers emit frame, content-type, referrer, and camera policy headers and block `.secrets/` and test artifacts.
- **Secret handling:** credentials, Mailpit links with tokens, and QR ticket codes are excluded from Git and redacted from logs.

| Risk | Mitigation | Verified by |
| --- | --- | --- |
| Cross-tenant data leak | Strict RLS + caller-privilege analytics RPC + per-user query cache keys | `tenant-rls`, `event-rls`, `analytics-rls`, `local-journey` |
| Overbooking / duplicate bookings | Unique `(event_id, attendee_id)` + event row lock | `seat-rls` (24 concurrent writes, p95 `56 ms`) |
| QR replay or cross-event scan | Event lock + unique `check_ins.ticket_id` + event-scoped lookup | `ticket-rls`, `local-tickets`, live 4-user rehearsal |
| Stale organizer overwrites | Optimistic `revision` check in `updateEvent` | `event-rls` |
| Staff role escalation / stale access | Column grants + immediate role revocation checks on every RPC/RLS read | `tenant-rls`, `event-rls`, `analytics-rls`, `ticket-rls` |
| Injection / XSS | Parameterized SQL, Zod validation, React text escaping | Static checks + CSP test |
| Public abuse / rate limits | Requires hosted WAF / Auth / Data API throttling evaluation | Open before public launch |

---

## 9. Verification Status and Recorded Results

Snapshot recorded **17 December 2026** on commit `c1e7a31` (`main`) with Node `v22.23.4`, Docker Desktop `29.8.2`, AWS CLI `2.43.7`, and local Amplify stack `seatrelay-4092d3` (`11` migrations applied, `0` pending).

| Check | Result | Details |
| --- | --- | --- |
| `npm ci` | Pass | 213 packages installed, 0 vulnerabilities |
| `npm run lint` (`oxlint`) | Pass | `0 warnings, 0 errors` (83 files, 116 rules) |
| `npm run typecheck` (`tsc -b`) | Pass | Clean |
| `npm test` (`vitest run`) | Pass | **16 passed** across 4 files (`attendance-model`, `seat-recovery`, `event-form`, `analytics-csv`) |
| `npm run build` | Pass | Clean Vite production build |
| `npm run test:bundle` | Pass | Entry `451,142` bytes (`136,093` bytes gzip) |
| `npm run test:e2e` (preview, `SEATRELAY_TEST_URL` unset) | Pass | **36 passed, 14 skipped, 0 failed** (7 backend specs × desktop & mobile skipped) |
| `npm run test:local` (Amplify Data API integration) | Pass | **34 passed, 0 failed, 0 skipped** (24 concurrent writes under contention, p95 `56 ms`) |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | Pass | **48 passed, 2 skipped, 0 failed** — all 14 backend E2E cases passed on desktop Chromium and Pixel 7 mobile. Only skips: 2 production-preview-only CSP checks in `browser-security.spec.ts` |
| `aws amplifygen3 local db lint --schema public,seatrelay_private --fail-on warning` | 3 warnings | `event_mail_recipient_id_fkey` (`unindexed_foreign_keys`, minor perf warning) + intentional `no_api_grant` on `seatrelay_private.event_mail` and `seatrelay_private.ticket_signing_key` (`plpgsql_check` extension absent) |
| 4-user manual rehearsal (`local:seat-worker` + `local:mail-worker` + Mailpit) | Pass | Real `/sign-up` + Mailpit verification for 4 accounts, draft privacy, 1-seat publish, discovery, booking + 2 waitlists, cancellation → Mailpit offer #1, **all attendee tabs closed** → idle expiry via `local:seat-worker` → Mailpit offer #2, accept, QR ticket retrieval, single check-in + replay check, analytics reload persistence, cross-tenant denial, event cancellation emailing only the confirmed guest, and full disposable fixture cleanup (`0` rows remaining) |
| Physical-device camera QR scanning | **Untested** | Only headless Chromium denied-camera, image upload, and manual code paths ran |

### Defects caught and resolved during verification (`c1e7a31`)

1. Duplicate `Browse sample events` link on `/events` empty state (`src/features/events/PublicEvents.tsx`) — removed header duplicate when the empty-state CTA is rendered.
2. Stale Playwright strict-mode locators from earlier UI redesigns across `tests/e2e/local-*.spec.ts` (exact `'Password'` input vs `"Show password"` toggle, exact `'Category'` select vs filter chips, separated venue/city elements, sibling `Recent activity` and `Seat counts` regions, stacked attendee KPI text, exact `'Workspace menu'`, and `dd .org-stat-value` metric selector).

**Minor non-blocking polish remaining:** `AllocationSummary.tsx` renders `"1 active offers"` (pluralized) when `offers === 1`.

---

## 10. Demo Scenario (2:45–3:00 Walkthrough)

Full narrated script: [docs/submission/DEMO_SCRIPT.md](docs/submission/DEMO_SCRIPT.md).

**Story:** an organizer publishes a **1-seat** Bengaluru meetup. Three synthetic guests compete for the seat while the organizer runs QR check-in and checks recovery analytics.

| Time | Action | What it proves |
| --- | --- | --- |
| 0:00–0:20 | Open `/` and show the 32-seat simulator and problem statement | Clear visual framing (clearly labeled illustrative) |
| 0:20–0:55 | Sign in as organizer → create org → complete 4-step wizard (`Capacity = 1`) → publish | Draft privacy, live preview, named time zone, real publishing |
| 0:55–1:25 | Guest 1 books the only seat; Guests 2 and 3 join the waitlist (`#1`, `#2`) | Capacity enforcement and strict FIFO ordering |
| 1:25–1:55 | Guest 1 cancels → Guest 2 receives a timed offer and Mailpit alert → idle expiry worker advances the offer to Guest 3 with attendee tabs closed | Transactional recovery and background expiry |
| 1:55–2:25 | Guest 3 accepts, opens QR ticket → organizer checks in once → scans again | Opaque HMAC ticket and replay-safe single admission |
| 2:25–2:45 | Show `/organizer/analytics` (`Confirmed=1`, `Check-ins=1`, `Recovered=1`), cross-tenant block, and event cancellation email | Honest reporting, tenant isolation, and clean lifecycle teardown |

---

## 11. Likely Judge Questions and Honest Answers

- **Why not just overbook by 20–30%?** Overbooking risks turning away confirmed guests when more people show up than expected. SeatRelay keeps reservations strictly within venue capacity and refills only released seats in FIFO order.
- **Are the demo metrics and 32-seat grid real?** The landing simulator, impact calculator, `/demo/events`, and `/organizer/preview` use clearly labeled sample data. Live `/events`, `/organizer/events`, `/attendee/*`, check-in, and `/organizer/analytics` run entirely against PostgreSQL and Amplify Auth.
- **What prevents double booking under a burst?** Every registration, cancellation, accept, decline, and capacity edit locks the `events` row first, paired with a unique `(event_id, attendee_id)` constraint. Our loopback contention test runs 24 concurrent writes + capacity edits (`p95 56 ms`) without violating capacity.
- **What if nobody has the app open when an offer expires?** Locally, `npm run local:seat-worker` runs `seatrelay_private.sweep_seat_offers()` every 5 seconds. In a hosted launch, that same function must be invoked by a scheduled cloud worker (not yet configured).
- **Can someone screenshot or replay a QR code?** Tickets carry an opaque HMAC token with no personal data. The first valid scan writes the unique `check_ins.ticket_id` row; every retry returns `already_checked_in` with the original admission timestamp and leaves the count unchanged.
- **How is email handled?** Locally, Mailpit captures Auth verification emails and `local:mail-worker` delivers offer/cancellation previews. Real-inbox delivery (e.g., SES or Resend with SPF/DKIM/DMARC) is required before public launch.
- **Who pays?** Hypothesis to validate: recurring organizer subscription for high-demand community/event series and recovery reporting. Pricing and willingness to pay are not yet validated.
- **Does it handle privacy and tenant boundaries?** Yes: RLS enforces isolation per user and organization, analytics returns only aggregates without PII, and the CSP + private signing key keep secrets out of the browser bundle.

---

## 12. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| AWS Amplify Gen 3 cloud subscription error blocks deployment | Documented explicitly in [docs/AWS_SETUP.md](docs/AWS_SETUP.md); keep local stack verified while resolving account access |
| Hosted offer-expiry scheduler keeps backend active continuously | Measure bounded active-window scheduling before launch (a 24/7 1-BCU loop would consume ~720 BCU-hours/month) |
| Duplicate email preview if Mailpit accepts before DB ack | Lease tokens + retry delays limit risk; production email integration needs provider idempotency keys |
| Physical camera QR quirks on iOS/Android browsers | Provide QR image upload and manual ticket code fallbacks; verify on a real phone before launch |
| Unsupported impact claims | Separate simulated calculator / demo screens from live cohort metrics and report exact counts |
| Scope creep into optional reference-kit features | Freeze v1 launch to core booking, recovery, check-in, and reporting; sequence extras afterwards |

---

## 13. Feature Gaps, Public-Launch Blockers and Costs

### Reference-kit features vs current implementation

| Feature | Current state | Core defect? |
| --- | --- | --- |
| 4-step event wizard (`Basics`, `Schedule`, `Registration`, `Review`) | **Implemented** (`OrganizerEvents.tsx`, `events-wizard.css`, live preview, Expand modal, unsaved-changes guard) | No |
| Configurable offer duration | **Implemented** (`events.offer_window_minutes`, `1–1,440` min, default `15`, capped by `confirmation_deadline`) | No |
| Registration pause / resume | **Implemented** (`events.registration_paused` — blocks fresh sign-ups and zeroes analytics `available`, keeps active offers, QR tickets, and check-in open) | No |
| Multi-device session management | **Implemented** (`AccountSettings.tsx` using Amplify `listSessions`, `revokeSession`, `revokeOtherSessions`; tokens never displayed) | No |
| Analytics CSV export | **Implemented** (`analytics-csv.ts` + `Export CSV` button in `OrganizerAnalytics.tsx`; RFC 4180 + formula-safe, zero PII) | No |
| Cover image upload | **Not implemented** — no `cover_image_url` column or storage bucket; decorative category artwork used and labeled | Optional feature |
| Member invitations by email | **Not implemented** — `OrganizationSettings.tsx` adds existing accounts by SeatRelay account ID only | Optional feature |

### Public-launch blockers (unverified — no cloud resources created)

1. **Reachable hosted deployment:** none exists yet.
2. **AWS Amplify Gen 3 cloud access (`ap-southeast-2`):** [docs/AWS_SETUP.md](docs/AWS_SETUP.md) records `"The AWS Access Key Id needs a subscription for the service."`
3. **Hosted offer-expiry scheduler:** `scripts/local-seat-worker.mjs` targets the loopback CLI only; a hosted cron/Lambda calling `sweep_seat_offers()` is required.
4. **Real-inbox transactional email:** `scripts/local-mail-worker.mjs` posts to local Mailpit only; production auth verification, offer alerts, and cancellation notices require a configured email provider.
5. **Hosted smoke test & physical-device QR camera check:** not yet run.

**Estimated effort to reach MVP public launch:** ~1–2 days of active engineering (~6–12 hrs), or ~1–3 calendar days including external AWS subscription / DNS / email-provider approvals.

### Cost summary

Details: [docs/AWS_COST_TRACKER.md](docs/AWS_COST_TRACKER.md).

- **Recorded local spend (through December 2026):** **$0** (0 SeatRelay AWS cloud resources created; excludes laptop, power, and internet).
- **Conditional hosted target:** **Amplify Basic ($0/month)** in `ap-southeast-2` pending account access. Under a small illustrative 4-event Bengaluru pilot (8 builds, 1,500 sessions, 3 GB transfer, 60k CDN requests, 16 active BCU-hours, 0.10 GB DB storage), usage stays inside published Basic allowances — **except** an always-on 24/7 expiry poller would exceed the 100 BCU-hour/month backend allowance (~720 BCU-hours). Real hosted invoices, scheduler costs, and email provider charges remain to be measured after deployment.

---

## 14. Validation Questions and Scope Boundaries

Before committing to commercial packaging or building optional extras, validate these questions with real Bengaluru event organizers:

1. **What is your actual no-show rate and cancellation timing?** SeatRelay assumes demand exceeds capacity and cancellations arrive before the confirmation deadline. Measure real baselines first.
2. **How long do you spend manually chasing waitlisted attendees today?** That baseline determines whether automated recovery saves meaningful time.
3. **Is a 15-minute offer window right for your audience?** Commuter meetups, weekend workshops, and hackathons may prefer different offer lengths or reminder windows.
4. **Do you need assigned seat selection or is general admission enough?** Live events currently track general-admission counts; assigned seat numbers add schema and UX complexity.
5. **Do your events involve ticket payments or refunds?** Out of scope for the MVP; paid events require payment-provider integration, webhook reconciliation, and refund policy rules.
6. **Would you pay a recurring fee for this, or expect event ticketing platforms to bundle it?** Commercial willingness to pay is still unvalidated.

---

## 15. Development Roadmap and Final Guidance

| Phase | Milestone | Status |
| --- | --- | --- |
| 0 | Verify toolchain, initialize Amplify Gen 3 local stack, write schema/architecture docs | Done |
| 1 | Landing page, seat simulator, impact calculator, responsive shells | Done |
| 2 | Verified accounts, private profiles, owner-managed organizations, RLS tests | Done (local) |
| 3 | Tenant-scoped event wizard, editing, publish/cancel, filtered public discovery | Done (local) |
| 4 | Transactional registration, FIFO waitlist, timed offers, idle worker, Mailpit previews | Done (local) |
| 5 | Opaque HMAC QR tickets, organizer check-in, replay protection | Done (local) |
| 6 | Organization analytics snapshot, occupancy, conversion funnel, explainable forecast | Done (local) |
| 7–8 | CSP, a11y, bundle budget, 48/50 connected E2E, 4-user live Mailpit rehearsal | Done (local) |
| 9 | Submission packet prepared ([docs/submission/README.md](docs/submission/README.md)); deadline **15 Jan 2027, 11:59 p.m. PST** (**16 Jan 2027, 1:29 p.m. IST**) | Open — pending ship gate |
| Post-MVP | Cloud deployment, hosted expiry scheduler, real-inbox email, physical-phone QR test, organizer pilot, optional extras (cover uploads, pause/resume, configurable offer window, email invites, CSV export) | Pending authorization |

**Final guidance:** keep the core seat-lock, expiry, and single-scan check-in invariants rock-solid before adding UI extras. Resolve the AWS Amplify subscription blocker, hosted expiry schedule, and real-inbox email integration next — those three items unlock both a live public launch and competition judging.

---

## Project Documentation

[Product requirements](docs/PRD.md) · [MVP technical PRD](docs/MVP_TECHNICAL_PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Database schema and ER diagram](docs/DATABASE_SCHEMA.md) · [API contracts](docs/API_CONTRACTS.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Security](docs/SECURITY.md) · [Testing strategy](docs/TESTING_STRATEGY.md) · [AWS setup](docs/AWS_SETUP.md) · [Cost tracker](docs/AWS_COST_TRACKER.md) · [Development roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Decision log](docs/DECISION_LOG.md) · [Changelog](docs/CHANGELOG.md) · [Hackathon evidence](docs/HACKATHON_EVIDENCE.md) · [Submission packet](docs/submission/README.md)
