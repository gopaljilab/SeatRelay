# Deployment checklist · Sydney

## Before a preview

- [x] Keep the configured region ap-southeast-2. Preserve the existing database and ordered migrations. Local setup is in [AWS setup](AWS_SETUP.md).
- [x] Build with npm ci and npm run build. Serve dist with the /index.html SPA fallback from amplify.jsonc.
- [ ] Obtain explicit authorization for AWS access checks. Check the original subscription error using a read-only Gen 3 app listing. Verify identity and the account's service entitlement with AWS support if it persists. Do not change region, plan or billing to work around it.
- [ ] Review and commit the intended source. Keep .secrets, amplify.local.json, environment files, Mailpit messages, screenshots with identifiers and browser traces private. Obtain separate authorization before pushing or deploying.
- [ ] Confirm a cost ceiling. [Operating assumptions](AWS_COST_TRACKER.md) cover a small pilot only. Local attribution is $0. Treat hosting, database activity, scheduling, email, logs and backups as unverified until measured. Avoid continuous polling against an idle hosted database.
- [ ] Obtain approval for a preview. Capture a restorable backup before changing an existing environment. Apply ordered migrations via the [Amplify backend workflow](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html). Check applied filenames, pending list, RLS, indexes, client type drift and access under real identities. Never copy local auth records, signing keys or fixture data.

## Runtime boundaries

- Amplify provides AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY per environment. Check the built CSP, SPA deep links, HTTPS, frame restrictions, camera policy and exact trusted preview origin. Verify signup, required email verification and reset callbacks on that origin. Repeat with the exact production origin only after approval.
- SEATRELAY_TEST_URL and SEATRELAY_LOCAL_APP_URL are local only. Never point fixture suites at a remote endpoint.
- [Amplify scheduling guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-postgres.html) places scheduling outside PostgreSQL. Proposed hosting uses EventBridge Scheduler invoking Lambda during active event windows. Define tolerable promotion delay, especially for one-minute offers. A minute cadence can add another minute of wait. Use overlapping retries safely and alarm on a missed heartbeat.
- Package workers/maintenance.mjs separately from Vite. Inject an execution-role credentials provider and the matching environment backend URL into maintenanceClient. The signed service_role bypasses RLS. Restrict amplifygen3:Connect to the intended backend identity. Never expose this client or AWS keys in frontend code. Invoke maintain(client) before mail processing. The local gateway accepts dummy signatures so local success cannot validate AWS IAM.
- For offers and cancellations inject a verified sender, HTTPS origin and SES v2 SendEmail transport into drainTransactional. Grant only authorized sender access. Confirm regional sandbox, sender identity, real recipient consent, DKIM, bounces, complaints, suppression and unsubscribe handling for optional mail. The adapter accepts a provider message ID as a handoff only. Invitations and optional updates still need hosted transports and verified retries. Keep the local workers off hosted endpoints.
- Emit counts, duration, failure class and request ID only. Alarm on stale offers, oldest unsent message age, exhausted attempts, authentication failures, 5xx rates, database consumption and spend. Never log passwords, reset URLs, invitation addresses or ticket codes.

## Release and recovery

- [ ] Rehearse two isolated tenants using approved preview accounts. Validate direct links, scheduling while all clients are closed, QR admission on real devices, duplicate receipt, cancellation mail, reports, CSV and recovery after a worker interruption. Use independent records to reconcile totals.
- [ ] Document the tested artifact and recovery point. Obtain production authorization. Verify migrations and repeat smoke checks after promotion.
- [ ] On incident stop affected workers, block writes if integrity is at risk, restore the last compatible frontend, and inspect schema and job leases. A frontend rollback leaves SQL changes in place. Prefer a tested forward migration. Restore data only after explicit approval, then reconcile registrations, offers, tickets and messages before reopening.
