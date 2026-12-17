# API contracts

Sample event pages use bundled fixtures, and dashboard preview states use the `state` query parameter. Account, organization, and event workflows use Amplify Auth and the live Gen 3 Data API.

## Phase 2 operations

| Interface | Access contract |
| --- | --- |
| Amplify Auth | Email sign-up must be verified before password login. Browser session persistence and logout use the Gen 3 SDK. |
| `profiles` | A signed-in caller can create their own profile, read it, and update `display_name`. The first account access creates a profile when needed. |
| `organizations` | Create with `name` and `slug`. The owner is derived from the verified session. Reads return owned organizations and organizations where the caller is a current member. Owners can update `name` and `slug`. |
| `organization_members` | Owner reads their roster, adds an account ID, updates `role`, and removes membership. A member can read their own membership. The composite key prevents duplicate assignments and the role grant prevents moving the row to another tenant. |

The browser uses PostgREST response data to distinguish an allowed mutation from a filtered request that affected zero rows. The account ID is available in private account settings and can be shared with an organization owner for membership.

## Phase 3 operations

| Interface | Access contract |
| --- | --- |
| Public event listing and detail | Anonymous and authenticated requests select public fields from published events. Discovery defaults to upcoming dates and supports title, city, and category filters. The detail UUID remains stable while the event is public. |
| Organization events | Owners and delegated organizers select events for a managed organization. Draft creation derives status and revision on the database. Updates include the observed revision. The database restricts mutable fields and checks permissions on each request. |
| Publication and cancellation | Update `status` on a managed event. PostgreSQL validates the transition and records its timestamp. Cancellation removes public visibility and leaves the event in the organizer workspace. |

## Phase 4 operations

| Interface | Access contract |
| --- | --- |
| `seat_action(p_event_id, p_action, p_offer_id?)` | Authenticated attendee RPC. Use `register`, `cancel`, `accept_offer`, or `decline_offer`. Accept and decline require the caller’s offer ID for that event. Returns a status such as `confirmed`, `waitlisted`, `canceled`, `registration_closed`, `offer_unavailable`, or `expired`. |
| `can_manage_event(p_event_id)` | Authenticated read-only role lookup. Returns true when the caller owns the event’s organization or has the organizer role for it. |
| `my_seats(p_event_id?)` | Returns only the caller’s registrations, event display fields, current FIFO position, and current offer with its deadline. |
| Notifications and organizer activity | The attendee reads privately addressed offer notifications. Authorized organization staff read allocation state and audit history only for their events. |
| `event_allocation_snapshot(p_event_id)` | Owner or delegated organizer. Reads capacity, confirmed seats, active holds, unreserved seats, waiting entries, accepted offers, recorded check-ins, and recent activity in one database snapshot. |
| Local offer worker | Calls a database-admin-only sweep for due offers and confirmation deadlines, without a browser session. |

Registration replays return the attendee’s existing state. A replayed acceptance or decline preserves the corresponding terminal state. Fresh registrations close at the event’s registration cutoff. A held offer ends at the earlier of the configured window (default 15 minutes) from issuance and the event’s confirmation deadline.

The seat command returns `event_staff` before creating a registration for the event’s owner or a delegated organizer. This restriction applies per organization. Ordinary team members, other organizations’ staff, and verified attendees can register under the normal rules. Existing reservations and waitlist entries retain their lifecycle when a role changes or the migration is applied.

A private mail queue records offer creation and the affected registrations when a published event is canceled. The loopback mail worker uses the Amplify local database CLI and posts previews to Mailpit. Browser roles cannot read or claim the queue. Hosted delivery remains a separate integration.

## Phase 5 operations

| Interface | Access contract |
| --- | --- |
| `my_tickets()` | Authenticated attendees list their own ticket metadata and admission time. Its statuses are `ready`, `checked_in`, and `revoked`. |
| `my_ticket_code(p_ticket_id)` | Returns the opaque code only to the attendee who owns the ready ticket. An unavailable or another user’s ticket returns null. |
| `record_check_in(p_event_id, p_code)` | Only the event’s organization owner or current delegated organizer can redeem. Successful and repeated scans return `checked_in` or `already_checked_in` with the original admission timestamp and attendee display name. Rejections return `forbidden`, `invalid_ticket`, `revoked_ticket`, or `event_unavailable`. |
| `check_ins` | RLS scopes admission reads to the ticket’s attendee and authorized staff for the event. The organizer’s count includes unique admissions for the selected event. |

Malformed codes and tickets belonging to another event return `invalid_ticket`. The database stores one check-in per ticket, so a retry returns the existing admission timestamp. Anonymous requests have no execute grant on the ticket RPCs.

## Phase 6 operations

`organizer_analytics(p_organization_id)` returns a read-only report with an `as_of` timestamp, organization totals, up to 12 recent events, and up to 12 upcoming events. Owners and delegated organizers are authorized on every request. Other callers receive `42501`. The function runs with caller privileges and retains source-table RLS. The response contains no attendee identifiers, ticket codes or names.

## Metric definitions

The live report uses published events scheduled from 90 days before the report time through the next 90 days. Drafts and canceled events are excluded. Totals cover the full cohort. Recent and upcoming event lists are limited for display.

| Metric | Definition |
| --- | --- |
| Published events and registrations | Counts of included events and unique event registrations. Demand includes canceled and expired registrations on those events. |
| Available seats | Sum of unreserved capacity with registration still open. Confirmed registrations and unexpired active offers occupy capacity. |
| Confirmed, currently waitlisted and active offers | Counts from current registration and offer state. Current waitlisted registrations can have an active offer. |
| Recorded check-ins | Count one admission per ticket. |
| Recovered seats | Count accepted waitlist offers, including offers issued after capacity increased. This cumulative metric retains an acceptance if that attendee later cancels. A separate count shows how many attendees with accepted offers checked in. |
| Recorded occupancy | Recorded check-ins divided by capacity across events that started at least 24 hours ago. Each event is weighted by its capacity. The rate is unavailable when none qualify. Recent events show their individual check-in counts as recorded. |
| Waitlist conversion | Accepted offers divided by waitlist joins. Funnel stages count joins, offers, acceptances and check-ins from accepted offers. Counts are by event registration. Declined, expired and revoked offers contribute to the offered stage. The rate is unavailable when nobody joined. |
| Forecast check-ins | For events with a future start, add observed admissions to eligible remaining confirmations multiplied by the attendance rate. Round and cap by confirmations and capacity. Total and event estimates are rounded independently. |

The historical attendance rate divides total recorded check-ins by total confirmations at eligible events. An eligible event started at least 24 hours ago and logged at least one admission. History requires a minimum of three such events and 20 confirmations. The dashboard uses an adjustable 70% assumption by default when the cohort is smaller. The assumption applies to the report in the current session. Events without any recorded admissions are absent from the historical rate, which can bias estimates upward. Forecasts do not affect availability or authorize more registrations.

The public impact calculator assumes the event begins fully booked. Expected no-shows equal capacity × no-show rate. Potential offers are limited by the expected no-shows and people waiting. Expected recovered attendees equal potential offers × offer acceptance rate × attendance after acceptance. Projected attendance equals capacity − expected no-shows + recovered attendees. Projected occupancy divides that attendance by capacity. Inputs are validated before calculation, and rounding only affects the displayed estimates.

## December 17 additions

The published_event and published_cover RPCs return only published event details by UUID. For discovery use public visibility and published status. A link holder can share the URL. An unlisted event is absent from discovery.

Owners call invite_teammate with p_org, p_email and p_role. team_invitations lists pending invitations for the caller as owner or verified recipient. resolve_invitation takes p_invite and p_accept. False means decline or owner revocation. Accepting consumes the invitation and preserves any existing role.

Recipient updates to notifications and event_notices are limited to is_read. Profiles expose event_updates to the profile owner. The private scheduled worker boundary is described in [deployment checklist](DEPLOYMENT_CHECKLIST.md).
