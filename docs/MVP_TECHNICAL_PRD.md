# SeatRelay MVP Technical PRD

**Status** · Implemented and verified locally as of December 15, 2026  
**Target market** · Bengaluru, India  
**Default event time zone** · `Asia/Kolkata`  
**Target AWS Region** · `ap-southeast-2`

## 1. Product goal and scope

SeatRelay helps organizers of capacity-constrained events fill seats released by cancellations. It offers each seat to the next eligible person in line, holds capacity while they decide, and issues a QR ticket when the booking is confirmed. Organizers can distinguish waitlist seats recovered from people who actually checked in. The initial audience is organizers of Bengaluru developer meetups, college events, hackathons, workshops, and conferences.

| Area | Current MVP behavior |
| --- | --- |
| Accounts and workspaces | Amplify Gen 3 provides email/password signup, email verification, sign-in, and sign-out. Mailpit captures verification email on the local stack. Users can edit their display name and copy their account ID. A single account can use the attendee workspace and manage an organization for which it has permission. |
| Organization roles | Owners create and edit organizations, invite teammates by email for acceptance with a matching verified account, and add existing accounts by ID. They can assign `member` or `organizer` and revoke access. Owners and delegated organizers manage events, use check-in, and view analytics for that organization. Booking at an event is available to eligible attendees, including ordinary team members and organizers from other organizations. Owners and delegated organizers cannot create a new attendee registration for an event they manage. Existing registrations retain their lifecycle when a role changes. |
| Event publishing | An authorized organizer creates a draft with title, description, category, venue, city, capacity, time zone, start time, registration cutoff, and confirmation deadline. Capacity is a whole number from 1 to 100,000. Drafts are visible in the organizer editor. Published events have shareable UUID links. Public discovery excludes unlisted events and lists upcoming public events and supports title, city, and category filters. Event details show venue capacity. |
| Event operations | The organizer can pause or resume new registrations, set the offer window, upload a cover thumbnail, choose public or unlisted visibility and edit published events subject to schedule, capacity, and revision checks. The event’s Seat activity view shows confirmed registrations, waiting entries, active offers, and recent transitions. Canceling an event removes it from public discovery, revokes outstanding offers and tickets, and preserves check-in and allocation history. |
| Attendee registration | One registration action confirms the attendee when space is available or places them on the FIFO waitlist when the event is full. Attendees can check their own queue position, withdraw before the event, and accept or decline an active offer. The same account gets one registration record per event. |
| Offers and tickets | SeatRelay adds an in-app notification for a timed offer. The offer view shows a countdown, the absolute deadline, and response actions. A loopback worker captures offer and organizer cancellation email previews in Mailpit. Confirmation issues a private digital QR ticket. |
| Door check-in | Organization owners and delegated organizers select a published event and verify a ticket with a camera, uploaded QR image, or pasted ticket code. Check-in is online and applies the same validation to all three inputs. A repeat scan returns the first admission time. |
| Reporting | Organization analytics reports available capacity, accepted waitlist offers, recorded check-ins, waitlist conversion, and an explainable attendance forecast. The landing-page simulator, calculator, and sample dashboard are illustrative. |

**Accessibility requirements** include labeled controls, visible keyboard focus, status text as well as color, useful error states, and reduced-motion support. The ticket and organizer check-in paths must remain usable without the camera. A physical-device rehearsal is part of pilot readiness.

## 2. Allocation, time, and check-in rules

| Record | Lifecycle |
| --- | --- |
| Event | `draft` → `published` → `canceled`, or `draft` → `canceled`. Canceled events are immutable. Analytics uses the start timestamp to distinguish recent and upcoming events. |
| Registration | New → `confirmed` or `waitlisted`. `waitlisted` → `confirmed` on timely acceptance. Eligible confirmed or waitlisted registrations can become `canceled`. An expired offer or closed confirmation window changes the waiting registration to `expired`. The event/attendee pair stays unique after cancellation or expiry. |
| Waitlist entry | `waiting` → `offered` → `fulfilled`. Withdrawal or unsuccessful resolution closes the entry. Each registration can have one waitlist entry. |
| Seat offer | `active` → `accepted`, `declined`, `expired`, or `revoked`. Each waitlist entry can have one offer. An active offer holds a seat until the allocation transaction settles it. |
| Ticket and admission | Confirmation issues a ticket. Its API view reports `ready`, `checked_in`, or `revoked`. A successful admission is retained if the event is canceled. |

1. **Capacity.** Confirmed registrations plus active holds must stay within capacity. An allocation or offer response settles expired holds before it uses capacity. Acceptance replaces a hold with a confirmed seat in the same transaction. A capacity cut below reserved seats is rejected. An increase can release capacity to the queue.
2. **Queue order.** FIFO follows the identity assigned to each waitlist entry under the event lock. Before assigning a newly requested seat, the transaction offers available capacity to eligible existing queue entries. The displayed position counts earlier entries still waiting. A held offer has its own deadline and state.
3. **Time.** The schedule is `registration_closes_at ≤ confirmation_deadline < starts_at`. Instants are stored as `timestamptz` and displayed in the event’s named time zone. New registration ends at the registration cutoff. Existing queue offers can continue until the confirmation deadline. An offer expires at the earlier of the configured window (default 15 minutes) after issuance and the confirmation deadline. The command samples database time after acquiring the lock. An acceptance at or after expiry cannot confirm a seat.
4. **Cancellation and expiry.** A participant can cancel an eligible registration before the event starts. A checked-in attendee’s seat stays reserved. Cancellation, decline, and expiry release the hold or confirmed seat and reconcile the queue in the same transaction. The loopback worker checks for due offers and closed confirmation windows about every five seconds, including when nobody has the page open. The current scheduler runs locally.
5. **Event cancellation.** The status change blocks new allocations and check-ins, closes active registrations and queue entries, and revokes outstanding offers. Ticket revocation follows the underlying registration change. Previous admissions remain in the database. The transaction queues a cancellation email preview for attendees who were confirmed or waitlisted at cancellation time.
6. **Check-in.** The command verifies the caller’s current organization role and the selected event’s published status, then looks up the opaque code for that event. The server stores one admission per ticket. A second scan returns `already_checked_in` and the original timestamp. The MVP has no enforced start/end admission window. No-show release at the door is deferred.

Seat actions, capacity reconciliations, event cancellation, and check-in share the event-row lock. PostgreSQL enforces uniqueness and event-scoped foreign keys. Offer notifications and allocation history are committed with the underlying changes. The local expiry sweep rechecks state under lock and skips events held by another transaction.

## 3. Logical database schema

PostgreSQL uses Amplify-managed Auth and versioned SQL migrations. Auth user IDs are text. Most application IDs are UUIDs. Waitlist and allocation history use ordered identity IDs. Explicit grants and row-level security apply to exposed tables.

| Relation | Principal fields and constraints |
| --- | --- |
| `auth."user"` and `profiles` | Amplify manages identity, email verification, and credentials. `profiles.user_id` references the Auth user and stores a private display name and timestamps. |
| `organizations` and `organization_members` | Organizations store `id`, `owner_id`, `slug`, and name. The owner and slug pair is unique. Membership is keyed by organization and user with role `member` or `organizer`. Ownership lives on the organization row. |
| `events` | UUID, organization, title, description, category, venue, city, schedule, time zone, capacity, status, lifecycle timestamps, and revision. |
| `event_registrations` | UUID, event, attendee, status, and timestamps. The event/attendee pair is unique across all states. |
| `waitlist_entries` and `seat_offers` | A waitlist entry has an ordered identity and a unique registration reference. An offer has a UUID, a unique waitlist entry reference, state, deadline, and resolution time. Relationships tie each record to the same event. |
| `tickets` and `check_ins` | A ticket belongs to one registration and holds a unique lookup digest. The opaque QR bearer is derived using a database-managed secret in a private schema. A check-in has a unique ticket reference, staff identity, and timestamp. |
| `notifications` and `allocation_logs` | Notifications are scoped to their recipient and specific seat offer. Triggers append allocation transitions with event, registration, optional offer, actor, and timestamp. |
| `seatrelay_private.event_mail` | Private, transactionally queued offer and cancellation messages. The loopback worker claims eligible jobs and captures their email in Mailpit. Browser roles have no access. |

The current design derives capacity from registration and offer state. Standalone seat-release records, enrollment snapshots, a general-purpose idempotency table, and administrative audit logs are proposed extensions. See the [database schema and diagram](DATABASE_SCHEMA.md).

## 4. Actual API contract

The React and TypeScript SPA uses the Amplify Gen 3 SDK for Auth and Data API requests. Resource reads use table queries governed by grants and row-level security. Trusted mutations call database RPCs. Existing browser routes such as `/events/:id`, `/attendee`, and `/organizer/events` are frontend routes. [API contracts](API_CONTRACTS.md)

| Interface | Authorization and result |
| --- | --- |
| Amplify Auth SDK | Email verification precedes password sign-in. The application uses the SDK for signup, sign-in, session lookup, verification resend, and sign-out. Reset links, password replacement and device session revocation use Amplify Auth. |
| `profiles`, `organizations`, `organization_members` | Own profile, owned or joined organizations, and owner-managed memberships. The caller’s identity determines ownership. |
| `events` | Public reads select published event fields. Owners and delegated organizers create drafts and update permitted fields in their organization. Edits, publishing, and cancellation send the expected revision. |
| `can_manage_event(p_event_id)` | Authenticated read-only role check. The public event page uses it to show **Manage this event** instead of offering a new attendee booking to event staff. |
| `seat_action(p_event_id, p_action, p_offer_id?)` | Authenticated attendee command for `register`, `cancel`, `accept_offer`, and `decline_offer`. An offer response must include an offer belonging to that caller’s registration for the event. Returns a domain status such as `confirmed`, `waitlisted`, `expired`, `event_staff`, or `registration_closed`. |
| `my_seats(p_event_id?)` and `notifications` | The caller can see their own registration state, queue position snapshot, active offer and deadline, and addressed notifications. |
| `my_tickets()` and `my_ticket_code(p_ticket_id)` | The caller can read their own ticket metadata. The QR code is returned only to the owner of a ready ticket. |
| `record_check_in(p_event_id, p_code)` | Event owner or delegated organizer. Returns `checked_in`, `already_checked_in`, `forbidden`, `invalid_ticket`, `revoked_ticket`, or `event_unavailable`. A successful or repeated scan includes the original receipt time and attendee display name. |
| `organizer_analytics(p_organization_id)` | Owner or delegated organizer. Returns one organization-scoped snapshot with report totals and bounded event lists. The report has no attendee names or ticket codes. |

An accepted seat offer returns `confirmed`. The attendee fetches the resulting ticket through `my_tickets()`. Repeated commands use the stored registration or offer state. The system relies on transaction checks and uniqueness for retries. A custom `/v1` gateway, mandatory `Idempotency-Key` header, and generic `409` business-error contract are outside the implemented API.

**Access requirements.** The trusted commands derive identity from the authenticated session. Row-level security isolates private profiles, attendee records, and organizations. Only published event details are available to anonymous callers. Browser roles have scoped reads and no direct write grants for the allocation or admission tables. The private ticket signing key stays outside the Data API.

## 5. Local acceptance and pilot milestones

| Acceptance area | Evidence already recorded |
| --- | --- |
| Accounts and tenant separation | Local email verification, account settings, organization creation and membership changes. Anonymous, attendee, ordinary member, delegated organizer, and unrelated tenant access checked through the Data API. |
| Event publishing | Draft creation and editing, stale-revision protection, publish and browse, schedule and capacity validation, and cancellation with public removal. |
| Attendee booking and queue | A free seat confirms, a full event queues, staff bookings at managed events are rejected, and the same organizer can book another organization’s event. Final-seat races and retries preserve capacity. |
| Seat recovery | Cancellation and expiry hand capacity to the next eligible person. Tests cover concurrent cancellations, a late acceptance racing the worker, active holds, retry behavior, and capacity edits. |
| Ticket and check-in | Confirmation issues a QR ticket. Authorized camera, image, and code flows are exercised with generated QR frames and test fixtures. Concurrent or repeated scans produce one admission. Event cancellation leaves previous admissions intact. |
| Reports and interface | Tests verify recovery and check-in totals, reporting permissions, forecast calculations, keyboard navigation, accessibility checks and responsive layouts. |

The [December 17 verification report](TEST_RESULTS.md) records **17 unit tests**, **38 integration runner tests** including parent tests, **48 connected browser checks** and **36 production preview checks** passed. Each browser suite skips checks specific to the other environment. Hosted verification and a pilot with real organizers remain separate milestones. [Test strategy](TESTING_STRATEGY.md) · [Hackathon evidence](HACKATHON_EVIDENCE.md)

| Milestone | Remaining work |
| --- | --- |
| Hosted pilot readiness | Verify account access and deployment approval for Sydney. Choose and test a hosted expiry scheduler. Rehearse check-in on physical phones under venue conditions. Confirm the admission window policy, privacy and retention rules, and recovery and usage monitoring. |
| Operations backlog | Decide whether the pilot needs real-inbox email delivery, attendee lookup or check-in-only staff. Define those contracts before adding them. |
| Expansion | Evaluate pricing and demand with organizers before paid ticketing or external integrations. Defer automatic no-show release until organizers agree on timing, attendee notice, ticket revocation, and fairness rules. |

## 6. Metrics and pilot decisions

| Metric | Implemented definition |
| --- | --- |
| Recovered seats | Accepted waitlist offers, including offers enabled by capacity increases. A later cancellation does not erase the acceptance. Recovered check-ins are reported separately. |
| Waitlist conversion | Accepted offers divided by waitlist joins in the report cohort. The rate is unavailable when nobody joined. |
| Recorded occupancy | Recorded admissions divided by venue capacity across included events that started at least 24 hours ago. This is a capacity measure. The report also shows individual recent-event admissions. |
| Attendance forecast | Recorded admissions plus outstanding confirmations multiplied by an attendance-rate estimate, rounded and capped by confirmations and capacity. Use history from events that started at least 24 hours ago and have recorded admissions when there are at least three qualifying events and 20 confirmations. Otherwise show an adjustable 70% assumption. |

Report totals cover published events in the rolling 90-day lookback and 90-day lookahead. Recorded occupancy and the attendance forecast represent different measures. The forecast never changes the seat limit. [Full metric definitions](API_CONTRACTS.md#metric-definitions)

For a pilot, collect occupancy, recovered attendees who check in, median time from release to acceptance, offer expiry, and organizer time spent on the queue. Agree on a comparable baseline before reporting uplift. A future no-show metric needs a defined confirmation snapshot and a completed-event policy. The product has local test evidence and illustrative examples. Measured customer impact is still a pilot outcome.
