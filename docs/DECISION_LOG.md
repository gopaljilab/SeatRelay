# Decision log

| Date | Decision | Rationale |
| --- | --- | --- |
| 2026-12-14 | Use the official Gen 3 CLI and its managed local stack. | Match the target Postgres, Auth and Data API runtime on a laptop while the account subscription error blocks cloud access. |
| 2026-12-14 | Keep the application config region-agnostic with Sydney as deployment intent. | The configured region is already `ap-southeast-2`; build-time values come from Gen 3. |
| 2026-12-14 | Vite SPA with React Router and the Gen 3 SPA fallback. | Support direct visits to public and role URLs while Phase 1 stays a static frontend. |
| 2026-12-14 | Use explicit demonstration data and defer auth UI and domain state to Phase 2+. | Validate the workflows and navigation while preserving the separation between illustrative examples and actual attendance. |
| 2026-12-14 | Design tenant isolation in SQL and evaluate trusted server commands for capacity mutations. | The capacity limit and idempotency must hold across simultaneous requests under one transaction boundary. |
| 2026-12-14 | FIFO with an unambiguous tiebreak and transparent occupancy calculations. | Keep the policy deterministic and understandable to organizers and attendees. |
| 2026-12-14 | Phase 2 models ownership on the organization and stores delegated access as `member` or `organizer`. | Keep consistent owner access without bootstrapping a duplicate owner membership. Team administration is owner-only. |
| 2026-12-14 | Add existing accounts to an organization by their shareable account ID. | Support real membership management while keeping the profile directory and account email addresses private. |
| 2026-12-14 | Use a private read-only ownership helper in membership policies. | The helper checks the current user while avoiding recursion through the organization read policy. |
| 2026-12-15 | Use UUID event URLs and keep sample events under `/demo/events`. | URLs stay stable through edits and public discovery queries only published records. |
| 2026-12-15 | Apply event status and schedule rules in PostgreSQL and send observed revisions with updates. | Enforce the event lifecycle through direct API calls and detect stale browser edits. |
| 2026-12-15 | Lock the event row for every reservation mutation and order FIFO by the assigned queue ID. | Confirmed registrations and held offers share one capacity limit, and same-time joins have a stable order. |
| 2026-12-15 | Hold each offer for at most 15 minutes, capped at the event confirmation deadline. | Keep the response window explicit and let each released seat advance through the queue. |
| 2026-12-15 | Run offer-expiry sweeps from a loopback-only local process. | Queues advance with no active browser, while hosted scheduling remains a deployment decision. |
| 2026-12-15 | Issue opaque QR tickets on confirmation and retain a digest in the ticket row. | An attendee can reopen the same code while it is ready. Browser roles cannot read the signing key or ticket lookup digests. |
| 2026-12-15 | Share the allocation event lock for check-in and store one admission per ticket. | Retries return the original admission and a race with cancellation cannot both admit the attendee and release their seat. |
| 2026-12-15 | Aggregate the analytics report in one read-only RPC that runs with caller privileges. | The organization role is checked on every request and existing RLS still covers reads. Totals share a consistent snapshot and stay complete when event detail lists are capped. |
| 2026-12-15 | Report recorded occupancy after a 24-hour cutoff and use a minimum forecast sample of three qualifying events and 20 confirmations. | The schema has a start time and recorded admissions. The report discloses the cutoff, missing check-in coverage and the adjustable default assumption for sparse history. |
