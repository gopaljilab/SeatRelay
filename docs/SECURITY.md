# Security design

SeatRelay uses verified Amplify Auth accounts and signed user tokens for the Data API. Profiles are private to their owners. Organization access is granted through ownership or a current membership. Organization owners alone manage team roles and membership. Published event pages and organizer analytics use live records. The public preview and sample gallery use demo data.

`seatrelay_private.owns_organization(uuid)` is a narrowly scoped security-definer function used by membership RLS. It compares the current signed-in user with the target organization's owner and returns a boolean. Its search path is empty, it lives outside the Data API's exposed schema, and execution is granted to `authenticated`. This policy helper avoids recursion between organization read policies and organization membership policies. Table grants restrict mutable columns, so users cannot transfer organization ownership, move membership rows between organizations, or change a profile's identity.

Event RLS checks organization ownership or an active `organizer` membership. Anonymous callers can select the columns needed for published details. Draft and canceled rows are limited to that organization's owners and organizers. Event organization IDs, lifecycle timestamps, and revisions are controlled by PostgreSQL. The event policy helper runs with caller privileges and uses the existing membership policies.

Seat tables grant authenticated callers scoped reads. The public RPC wrapper calls a private transaction function with an empty search path. The private function derives the attendee from `auth.uid()`, checks new sign-ups against verified email, and verifies offer ownership before a response. Queue rank is returned as a count for the caller's own registration. The scheduler entry point requires the local database administrator. Per-organizer activity is checked against current membership through RLS.

The Phase 5 ticket code is an opaque HMAC derived from a random ticket UUID and a database-generated 32-byte key. The key is stored in an RLS-protected private schema with no browser grants. The public ticket table retains a SHA-256 digest with column access limited to metadata. The attendee RPC returns the code only to the owner of a ready ticket. The check-in RPC rechecks the organizer’s access under the event lock and returns the attendee display name and timestamp on a successful scan or replay. Camera and file decoding happens in the organizer’s browser.

The Phase 6 reporting RPC requires an organization owner or a current delegated organizer. It uses caller privileges so the existing RLS policies also govern its reads. The report contains event metadata and aggregate counts. The browser scopes its query cache to the signed-in user and organization.

Phase 7 production builds place a Content Security Policy in the HTML. Scripts and fonts come from the app origin, and browser requests can reach the exact configured HTTPS Amplify backend or local loopback gateway. The Zod parser runs with runtime code generation disabled. The local servers send frame, content-type, referrer and camera policy headers, and the dev server denies generated browser test artifacts. Hosted response headers still need verification during deployment. [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) · [Zod CSP configuration](https://zod.dev/compile)

| Risk | Planned prevention and verification |
| --- | --- |
| Tenant data leakage | RLS policies isolate memberships, private attendee rows and organization records. Test anonymous, attendee, organizer and cross-organization paths through the Data API. |
| Authorization bypass | Verify authenticated identity and role before every trusted mutation. Reject direct browser writes to allocation and audit tables. Never treat preview routes or client state as authorization. |
| Injection and XSS | Parameterize SQL, validate input with Zod or database constraints where appropriate, and use React text rendering. Require a reviewed sanitization strategy before supporting rich text. |
| Duplicate registration or overbooking | A unique event/attendee pair and event-row locking. Live integration tests exercise the final seat, repeated requests, concurrent cancellations and acceptance after expiry. |
| Ticket replay | The QR contains an opaque bearer with no attendee data. Treat the code as private until admission. The event lock and unique check-in constraint make a copied or repeated scan return the first receipt after admission. |
| Sensitive data exposure | Keep DB credentials and private keys outside browser bundles and Git. Redact passwords, mail, tokens and personal data in logs. Build env forwards only the Gen 3 backend URL and publishable key. Vite blocks requests for `.secrets/` and the generated local state file. |
| Abuse | Evaluate supported rate limits for authentication, registration and check-in. Add monitoring thresholds for operational endpoints when they exist. |

Do schema changes through forward-only reviewed migrations. Preserve least-privilege grants and test executable privileges as well as row access. Use loopback services for local development. Local Mailpit is intended for captured development email.
