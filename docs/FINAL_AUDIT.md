# SeatRelay local release audit · 17 December 2026

The working tree started clean on main at 9b3c4e8. There were no newer local commits. This review covers local changes after that commit. No account, billing, hosting, remote Git or production data changes were made.

## Implementation checklist

- [x] Reuse the Gen 3 backend and start the trusted Vite frontend. Check dependencies, routes, API calls, authorization boundaries, migrations and representative user journeys.
- [x] Add password recovery, owner organization editing and invitations. Verify account ID management remains available.
- [x] Add direct-link visibility and bounded event thumbnails. Prevent discovery through unfiltered table reads by ordinary visitors.
- [x] Persist notification receipts and optional event updates. Keep sensitive mail and signing data outside the browser.
- [x] Verify concurrency, role boundaries, QR replay, admission history, CSV calculations and the end-to-end waitlist flow.
- [x] Prepare a signed worker interface and test browser denial. Keep invocation and external delivery disabled.
- [ ] Validate real devices, clock-boundary reminders, hosted identity and permissions, operational recovery and real delivery.

## Findings and corrections

Owners could edit name and slug through RLS but the form incorrectly claimed editing was unavailable. The editor now uses existing column grants. The invitations tab had a hardcoded zero and no actions. Owner-issued invitations are scoped to the verified address, expire after seven days and are consumed under a row lock. Existing membership is never promoted by a conflicting insert.

The CSV encoder missed formulas with leading spaces. It now catches padded operators and quotes CSV fields. A controlled preference checkbox initially displayed stale state during a save. It now reflects the pending choice and returns to the stored setting on failure. Database lint identified a missing recipient index. The final migration adds that index and two worker lookup indexes.

## Changed areas

- src/features/auth, organizations, events, registrations, tickets and analytics contain the UI and query changes. The new CoverField generates JPEG thumbnails. src/lib/database.types.ts was regenerated locally.
- Six forward migrations follow the original eleven. They add invitations and read receipts, unlisted access, lifecycle notices, JPEG thumbnails, signed maintenance RPCs and lookup indexes.
- scripts/local-*-worker.mjs, scripts/check-layout.mjs, scripts/rehearse-notices.mjs and workers/maintenance.mjs cover workers, smoke checks and server integration boundaries.
- Tests extend account, event, journey, seat, layout, CSV and database coverage. New suites cover invitation authorization and worker restrictions.

See [inventory](FEATURE_STATUS.md), [evidence](TEST_RESULTS.md), [limitations](KNOWN_LIMITATIONS.md) and [deployment checklist](DEPLOYMENT_CHECKLIST.md). The audit uses selected code review and automated workflows. It does not certify every component, every accessibility criterion or every possible race.
