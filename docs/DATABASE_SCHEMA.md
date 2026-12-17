# PostgreSQL schema

Phase 2 creates `profiles`, `organizations`, and `organization_members` in `public`. Phase 3 adds `events`. Phase 4 adds registrations, waitlist entries, offers, notifications, and allocation logs. Phase 5 adds tickets and check-ins. Administrative audit logs are planned. The reserved `auth` and `amplify` schemas belong to Amplify. Auth user IDs are text. Organization and event IDs are UUIDs. Event instants use `timestamptz`, with Asia/Kolkata as the Bengaluru default for event time entry and display.

| Table | Principal fields and constraints | Access policy intent |
| --- | --- | --- |
| profiles | `user_id` PK references the Amplify user, `display_name`, timestamps | Signed-in users can create, read and update their own profile name. |
| organizations | `id` PK, immutable `owner_id` FK, unique owner + slug, `name` | Owners and current members read. Owners can create and rename their own organizations. |
| organization_members | `organization_id` and `user_id` composite PK/FKs. Roles are `member` and `organizer`. | Owners see and manage their roster. Members see their own membership and can read the organization. |
| events | UUID PK used in the public URL, immutable organization FK, schedule/time zone, capacity, status, publish and cancellation timestamps, revision | Public reads are limited to published rows. Owners and delegated organizers manage events in their own organizations. |
| event_registrations | UUID PK, event and attendee FKs, unique event + attendee, constrained state, timestamps | The attendee and authorized event staff read; mutations use seat commands. |
| waitlist_entries | Ordered identity PK, unique registration FK, event ID, join time and state | Attendees read their own position. Authorized event staff can read event queues. |
| seat_offers | UUID PK, one offer per waitlist entry, event ID, creation/deadline and resolution timestamps | Attendee and authorized event staff read; all writes use trusted database operations. |
| tickets | `id` PK, `event_id`, unique `registration_id`, composite event/registration FK, unique digest, `issued_at`, `revoked_at` | Attendees and authorized event staff can read scoped metadata. Only the attendee can retrieve the ready ticket’s code through an RPC. |
| check_ins | `id` PK, `event_id`, unique `ticket_id`, composite event/ticket FK, recorded staff identity `checked_in_by`, `checked_in_at` | Attendees and authorized event staff can read scoped admission records. The trusted command alone records check-in. |
| notifications | UUID PK, recipient FK, unique offer relationship and timestamp | The recipient reads their offer notifications. |
| allocation_logs | Identity PK, event-scoped registration FK, optional offer ID, action, actor and timestamp | Authorized event staff read; triggers append in the same transaction. |
| seatrelay_private.event_mail | UUID, event/recipient references, optional one-to-one offer reference, retry schedule, claim token and delivery timestamp | Database triggers enqueue. The loopback worker claims eligible messages. Browser grants are revoked. |
| audit_logs | `id` PK, organization FK, actor FK, action, entity ID, minimal metadata | Authorized managers read scoped audit trails; trusted commands append |

Use leading indexes for foreign keys and policy predicates. If a table stores an event ID for lookup as well as a parent registration ID, use a composite FK tying both to the same event. Prevent users from reading other queue participants or assigning their own organizational roles. Explicit grants and operation-specific RLS policies are part of every applicable migration. Use `(select auth.uid())` in policies for the calling user. [AWS guidance for database authorization](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

Organization ownership lives on `organizations.owner_id`. Owners retain access independently of membership rows. A profile cannot be removed while it owns an organization. Ownership transfer and organization deletion require a future lifecycle workflow.

New events start as drafts. A draft can be published or canceled. A published event can be edited or canceled. A canceled event is immutable and available only to its organization managers. PostgreSQL checks that registration closes by the confirmation deadline, that confirmation precedes the event, and that registration still closes in the future when publishing or changing a published schedule. The app uses the current revision in update requests to detect stale edits.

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
    ORGANIZATIONS ||--o{ AUDIT_LOGS : records
```

## State transitions

| Record | Intended transitions |
| --- | --- |
| Registration | New → confirmed when a seat is available, or waitlisted otherwise. Waitlisted → confirmed on timely acceptance. Confirmed or waitlisted → canceled by cancellation. Waitlisted → expired if an offer or the confirmation window expires. |
| Waitlist entry | Waiting → offered → fulfilled on acceptance. Cancellation, decline, or expiry closes the entry. |
| Seat offer | Active → accepted, declined, expired or revoked. A completed offer is immutable. |
| Digital ticket | Issued at confirmation. Ready → checked in after a successful scan, or ready → revoked when the registration or event is canceled. Event cancellation preserves any prior check-in. |

The event row lock serializes registration and offer decisions. Event cancellation invalidates active offers and closes active registrations. An account can register once per event; repeated calls return the existing state. FIFO follows the queue identity assigned under the event lock.

The Phase 5 migration backfills tickets for confirmed registrations on published events. Seat confirmation and ticket creation share a transaction. Check-in and registration cancellation acquire the same event lock, and an admitted attendee’s seat cannot return to the waitlist. The unique `check_ins.ticket_id` constraint keeps retries and parallel scans to one admission. The ticket key lives in `seatrelay_private.ticket_signing_key` with RLS enabled and no client grants.

## December 17 additions

- Public events default to visible. Unlisted rows stay out of ordinary visitor SELECTs. The published_event and published_cover functions resolve published UUIDs only. Cover payloads are bounded at 60,000 base64 characters. Event permissions apply to edits.
- Each private team invitation belongs to one organization and one normalized email. The organization owner can revoke. The verified invitee can decline or accept while valid. A locked consume operation prevents duplicate grants. Existing account-ID grants remain unchanged.
- Existing notifications retain their unique offer references. Event notices supplement them with registration milestones. The recipient can change only is_read. Profiles store the optional event_updates preference. Private update_mail rows reference notices and hold leases and retry counts.
- run_seat_maintenance, claim_transactional_message and finish_transactional_message require signed server access. No browser role can invoke them.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ TEAM_INVITES : issues
    PROFILES ||--o{ EVENT_NOTICES : receives
    EVENTS ||--o{ EVENT_NOTICES : generates
    EVENT_NOTICES ||--o| UPDATE_MAIL : queues
```
