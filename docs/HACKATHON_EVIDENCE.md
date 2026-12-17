# Hackathon evidence

**SeatRelay · AWS Amplify Your Ideas · #commercial-potential**  
Local build session dated 2026-12-14 (India). [AWS Builder Center event](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas)

## Official AWS Amplify skill used

The official skill was already installed before this session. The coding agent opened `~/.agents/skills/aws-amplify/SKILL.md` (version 3) and applied these bundled references:

| Skill reference | What it changed |
| --- | --- |
| `getting-started.md` and `backend-local-setup.md` | Created a Vite app first, then ran the Gen 3 local full-stack initializer. |
| `backend-local-run.md` and `backend-local-dev-server.md` | Started Vite through the CLI and used its dynamically selected port and trusted origin. |
| `backend-page-with-login.md` and `backend-sdk-auth.md` | Passed through only the backend URL and publishable key in Vite, and checked Auth SDK methods and the signed-out session. |
| `backend-database-local.md` | Queried and linted the local PostgreSQL database through the Amplify CLI. |
| `backend-available.md`, `backend-auth-data-api.md` and `backend-sdk-client.md` | Scoped the API and architecture to Amplify Auth, the Data API, RLS and supported PostgreSQL operations. |
| `core-routes.md` | Configured `spa_fallback` for browser routes in a future hosted build. |

The user-configured skill installation was reused. [Official AWS instructions for coding agents](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html) · [Official local workflow](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html)

## Observed commands and results

| Command or probe | Result |
| --- | --- |
| `node --version`, `npm --version`, `git --version` | Node 22.23.4, npm 10.9.9, Git 2.54.0. |
| `docker version`, `docker compose version` | Docker 29.8.2 client and server and Compose 5.6.0. Initially the daemon was stopped. Launching the installed Docker Desktop made it reachable. |
| `aws --version`, `aws amplifygen3 help`, `aws configure get region` | AWS CLI 2.43.7, Gen 3 help available, configured region `ap-southeast-2`. |
| `aws sts get-caller-identity` | Succeeded. Account and identity output suppressed. |
| `npm create vite@latest . -- --template react-ts --no-interactive` | Created the React and TypeScript scaffold with Create Vite 9.4.1. |
| `aws amplifygen3 local init --type fullstack --app seatrelay` | Returned `ok: true`; created `amplify.jsonc`, the migrations scaffold and gitignored local state, and installed the four Gen 3 SDK packages. |
| `aws amplifygen3 local run`, `aws amplifygen3 local status` | Started and reported the CLI-managed Docker backend and Mailpit. The CLI verified the signed AWS local image version 1.2.1. Vite selected 5174 because 5173 was busy. |
| `aws amplifygen3 local db query`, `local db lint --fail-on warning`, `local migration list` | PostgreSQL 17.12 returned `ready=1`. Lint returned zero findings. Migration list was empty as expected before Phase 2. |
| SDK and HTTP probes | Auth SDK listed enabled email/password methods and returned a signed-out session. The Data API and Mailpit responded with HTTP 200. Auth preflight returned HTTP 200 with the exact Vite origin. |
| `git check-ignore -v` and Vite HTTP checks | Confirmed Git exclusion of database password, machine-local Amplify state and local environment files. Vite returned HTTP 403 to HEAD requests for the password file and the machine-local state file. |

## Frontend verification

| Command | Result |
| --- | --- |
| `npm ci` | Clean install from the lockfile in an isolated temporary directory. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Passed. The production build generated `dist/`. |
| `npm test` | Four Vitest tests passed. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | Eight Playwright tests passed across desktop and mobile Chromium against `local run`. The initial run required `npx playwright install chromium` for the project's browser version. |
| `npm run test:e2e` | Eight Playwright tests passed across desktop and mobile Chromium against the Vite production preview. |

Playwright visual inspection captured the landing page at desktop and mobile widths and the organizer overview at desktop width. Timestamped raw logs and browser outputs are local. The sanitized captures are in `output/playwright/` in this checkout.

## AWS status and scope

The user reported the Gen 3 cloud error “The AWS Access Key Id needs a subscription for the service.” Local development and STS verification succeeded in the foundation session. Cloud access and deployment in Sydney remain unverified, and the configured region is `ap-southeast-2`.

## Phase 2 local checks — 2026-12-14

The official Amplify skill's migration, auth email, client SDK, membership-policy, and database lint references informed the implementation. The SQL uses the documented private ownership lookup pattern to keep cross-table RLS checks free of recursion. [Amplify row-level security guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

| Activity | Observed result |
| --- | --- |
| `local migration create`, `local migration apply`, `local migration list` | Two migrations applied for profiles, organizations and memberships. A repeat apply skipped both recorded migrations. |
| `local gen-types --output-file src/lib/database.types.ts` | Generated the browser client's PostgreSQL types from the local schema. |
| `local db lint --schema public,seatrelay_private --fail-on warning` and `local db query` | Zero lint findings. PostgreSQL reported RLS enabled on all three application tables. |
| `local stop`, `local run`, `local status` | Restarted the local stack to load email verification settings and preserved the database volume. Gateway, auth and Postgres reported healthy. |
| `npm run test:local` | Six policy scenarios passed through the Gen 3 Data API using two tenant owners, one teammate and anonymous requests. The teammate immediately lost access after owner revocation. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | Ten desktop/mobile browser checks passed. Mailpit captured verification email, unverified sign-in was refused, and verified sign-in, profile editing, membership changes and sign-out worked. |
| `npm run test:e2e` | Eight frontend-only checks passed against the production preview. The two local-account checks ran separately against `local run`. |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Passed, including four Vitest tests. A build using the local backend URL and publishable key also passed, with Vite reporting a chunk-size warning for its 544 kB entry chunk. |

Disposable accounts and organizations used by the local validation were removed by their test keys. A final query found zero remaining test accounts and zero test organizations. The CLI reports `ap-southeast-2`. Zero AWS resources were created in Phase 2.

## Phase 3 local checks — 2026-12-15

Used the official Amplify skill's local migration, data grants, and RLS references to add `events`. The policy helper uses the current organization's owner or delegated organizer role. The browser uses filtered Data API reads for public events. PostgreSQL enforces the draft, publication, and cancellation lifecycle. [Amplify local workflow](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html) · [Amplify RLS guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

| Activity | Observed result |
| --- | --- |
| `local migration create`, `local migration apply`, `local gen-types` | Applied the event migration and regenerated the SDK schema types. A repeat apply skipped all three recorded migrations. |
| `local db lint --schema public,seatrelay_private --fail-on warning` | Zero lint findings. |
| `npm run test:local` | Eleven live policy scenarios passed across two suites. Event checks covered anonymous writes, cross-tenant draft reads and mutations, delegated roles, revocation, cancellation, and stale updates. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | All 12 desktop and mobile Chromium checks passed. The event flow covered draft privacy, edits, publishing, title/city/category search, details, and cancellation. |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Passed, including all eight Vitest tests. The backend-enabled production build also passed with Vite's existing entry-chunk size warning. |

The configured region is `ap-southeast-2`. Phase 3 created and deployed zero cloud resources. Local tests removed disposable accounts and organizations by fixture key. The final check found zero matching accounts or organizations and zero pending migrations.

## Phase 4 local checks — 2026-12-15

Applied the seat tables, transactional RPCs, and FK indexes through the official Amplify Gen 3 migration workflow. The skill’s RLS and RPC guidance informed the command boundary. The browser has scoped read grants on seat records, and commands derive their actor from the Amplify-authenticated session. [Amplify RPC guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api-rpc.html)

| Activity | Observed result |
| --- | --- |
| `local migration apply`, `local gen-types`, `local db lint --schema public,seatrelay_private --fail-on warning` | Applied three new migrations, regenerated SDK types, and passed database lint with zero findings. |
| `npm run local:seat-worker` | The running worker advanced a FIFO queue after a disposable offer expired while the test client made only read requests. |
| `npm run test:local` | All 17 scenarios across the tenant, event, and seat suites passed. Six seat scenarios covered the last-seat race, repeated calls, unauthorized actions, concurrent cancellations, acceptance after expiry, and idle queue recovery. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | All 14 desktop and mobile browser checks passed. The seat journey exercised registration, FIFO waiting, cancellation, a private in-app notification, and acceptance. |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Passed, including eight Vitest tests. The backend-enabled build also passed with Vite’s existing entry-chunk size warning. |

The loopback Amplify stack and worker were left running. Phase 4 kept `ap-southeast-2` configured and created or deployed zero cloud resources.

## Phase 5 local checks — 2026-12-15

Read the installed AWS Amplify skill and applied its Gen 3 guidance for migrations, scoped RPCs, row-level security, and the supported `pgcrypto` extension. The ticket code is available through an attendee-only RPC. The organizer’s check-in RPC checks current event access and serializes admission with cancellation. [Amplify RPC guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api-rpc.html) · [Amplify row-level security guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

| Activity | Observed result |
| --- | --- |
| `local migration create`, `local migration apply`, `local gen-types`, `local migration list` | Applied the QR ticket migration and regenerated SDK types. A registration that was already confirmed received a ready ticket during migration. The repeat apply skipped all seven migrations and the list showed no pending migrations. |
| `local db lint --schema public --fail-on warning` | Passed with zero findings in the exposed schema. The private-schema lint had no errors and reported one expected `no_api_grant` warning for the intentionally inaccessible signing-key table. |
| `npm run test:local` | Passed 23 live scenarios in four suites. The six new scenarios verified attendee-only ticket retrieval, denied direct writes, role and event scoping, parallel scans, replay timestamps, canceled tickets, and check-in racing with cancellation. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | All 16 local desktop and mobile Chromium checks passed. The two ticket checks generated QR images in the attendee browser, redeemed them via file, replayed the code through a simulated camera stream and manual input, verified the admission count remained one, and verified the attendee could no longer cancel or open the organizer scanner. |
| `npm run test:e2e` | All eight standalone production preview checks passed. Eight authenticated checks were skipped in the standalone run and passed in the live run above. |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Passed, including all eight Vitest tests. The Amplify-enabled production build passed with the existing Vite entry-chunk size warning. |

The final database check found zero remaining disposable accounts and organizations. Camera verification used generated frames in Chromium. The local application remained online on port 5174. The configured AWS region was `ap-southeast-2` and this phase created and deployed zero cloud resources.

## Phase 6 local checks — 2026-12-15

Read the installed AWS Amplify skill and its migration, RLS and type-generation references. The new analytics RPC uses caller privileges and checks organization ownership or current organizer membership before computing its report. It returns event metadata and aggregate counts from existing RLS-protected tables. [Amplify database functions](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api-rpc.html) · [Amplify row-level security](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

| Activity | Observed result |
| --- | --- |
| `aws amplifygen3 local migration create --description add_organizer_analytics`, `local migration apply`, `local gen-types --output-file src/lib/database.types.ts` | Created and applied the analytics migration and regenerated the SDK types. A repeat apply skipped all eight migrations. |
| `local db lint --schema public --fail-on warning` | Passed with zero findings. |
| `npm run test:local` | Passed 26 live scenarios across five suites. Three new scenarios verified report scope and queue totals, distinct occupancy and historical attendance denominators, authorized roles, tenant isolation, and immediate access revocation. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | Passed 18 desktop and mobile Chromium checks against the local stack. The analytics tests exercised sign-in, forecast assumptions, updated counts after check-in, organization switching and the empty report. |
| `npm run test:e2e` | Passed eight standalone preview checks. The ten authenticated checks required the local stack and passed in the live run. |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Passed, including all 12 Vitest tests. The Amplify-enabled production build passed with the existing Vite entry-chunk size warning. |

The final database check found zero remaining disposable accounts and organizations and confirmed the event lifecycle trigger was enabled. The application remained available at `/organizer/analytics` on port 5174. AWS stayed configured for `ap-southeast-2`. Phase 6 created and deployed zero cloud resources.

## Phase 7 local checks — 2026-12-15

Read the installed Amplify skill and its local command, trusted origin, SDK retry and PostgreSQL guidance. Confirmed the backend trusted both loopback frontend origins before serving the production preview and kept the Gen 3 transport’s retry behavior. Ran the checks against the local Data API. [Amplify database access guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

| Activity | Observed result |
| --- | --- |
| `aws amplifygen3 local db lint --schema public --fail-on warning` and `npm audit` | Zero public schema findings and zero dependency advisories in the audit. |
| `npm run test:local` | Passed 27 scenarios across five suites. The added burst sent 24 registration requests and retries for six attendees while an organizer edited capacity. All persisted counts stayed within the final capacity. This loopback run recorded p95 write latency of 87 ms. |
| `aws amplifygen3 local stop` and `aws amplifygen3 local run` | A disposable event and its expired seat offer persisted through the data-preserving restart. The worker started while the stack was down, retried, and issued exactly one FIFO replacement offer and notification within 20 seconds of starting the stack. |
| `npm run build`, `npm run test:bundle` | The Amplify-enabled initial JavaScript entry fell from 548,546 to 458,900 bytes before compression, and every chunk passed its size budget. Motion loads when the user operates the seat simulator. |
| Generated QR sample comparison | The previous decoder read 65 of 80 generated ticket images. The current production bundle read all 80 using integer-scaled QR images and a clean-image decoding fallback. |
| `npm run test:e2e` in standalone and Amplify-enabled previews | The standalone run passed 22 checks. The Amplify-enabled production run passed all 34 desktop and mobile Chromium checks, including CSP, keyboard focus, axe scans, camera-denial fallback, and recovery from failed page and Data API requests. |
| WebKit keyboard and accessibility smoke | Passed reflow, keyboard navigation, simulator interaction, and axe checks at 320 px and 1280 px. The Firefox runner failed to launch with a profile-directory error on this host. |
| `npm run lint`, `npm run typecheck`, `npm test` | Passed, including all 12 Vitest tests. |

The production HTML carries its resource policy. The local preview also enforces frame restrictions through HTTP headers. The deployed response headers and hardware camera behavior remain separate checks for the pilot.

The temporary production preview was stopped. The official local stack and seat worker were left running on the original ports. All eight migrations remained applied, and the final check found zero disposable accounts or organizations. AWS remained configured for `ap-southeast-2`. Phase 7 created and deployed zero cloud resources.

## Phase 8 local checks — 2026-12-15

Reused the running Amplify Gen 3 stack started by `aws amplifygen3 local run`. Read the installed skill and its local run, command, trusted origin and auth user references. `aws amplifygen3 local status` showed a healthy gateway, database and auth service. An auth preflight accepted `http://localhost:5174`, and `aws amplifygen3 local migration list` showed all eight migrations applied. The UI continued to use the existing RLS-protected Data API and authentication.

| Activity | Observed result |
| --- | --- |
| `npm run test:local` and `aws amplifygen3 local db lint --schema public --fail-on warning` | All 27 database scenarios passed across five suites, with zero public schema findings. The 24 concurrent registration writes and retries stayed within event capacity. |
| `SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e` | 48 checks passed across desktop Chromium and Pixel 7 emulation against the local Amplify stack. The connected browser journey verified organization setup, event publication, discovery, registration, seat recovery, QR check-in, duplicate scan handling, analytics and cross-tenant activity access. The two production-only checks passed in the separate preview run. |
| `npm run test:e2e` against the standalone production preview | 36 checks passed. The 14 checks that require a live backend were scheduled in the Amplify-enabled run. |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:bundle` | Passed, including 12 unit tests and the production build with local Amplify settings. The entry was 462,961 bytes before compression, within the 475,000 byte budget. |
| QR camera frame comparison and mobile reflow | The primary camera decoder read 69 of 80 generated frames. With the fallback, it read all 80. The workspace showed no horizontal page scrolling at 280, 320, 390, 850 or 1280 CSS pixels. |

The browser tests used synthetic events and accounts and simulated the camera in Chromium. The final database check found zero disposable accounts or organizations. Pilot feedback and physical-device camera behavior remain to be verified. AWS stayed configured for `ap-southeast-2`. Phase 8 created and deployed zero cloud resources.

## Phase 9 submission rehearsal — 2026-12-15

Read the installed `aws-amplify` skill and its local workflow guidance again to verify the submission evidence. `aws agent-toolkit list-installed-skills` returned `aws-amplify` for the installation used by Codex. The recorded skill file reports version 3. The [filtered CLI transcript](submission/AMPLIFY_EVIDENCE.txt) also records the region, healthy local services, eight applied migrations, zero pending migrations, and zero public schema lint findings. The original initialization and each phase’s skill-assisted decisions are recorded above. [AWS Agent Toolkit CLI reference](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html)

The [connected demo rehearsal](../tests/e2e/local-journey.spec.ts) passed in desktop Chromium and Pixel 7 emulation against the existing Amplify stack. It covered organization creation, event publication, a waitlist offer after cancellation, ticket retrieval, a single admission after a repeat scan, analytics, and denial of access to a different tenant. The cleanup query returned zero disposable rehearsal accounts or organizations. The frontend responded on `http://localhost:5174/`. No cloud resources were created or deployed, and the submission packet remains local. [Submission packet](submission/README.md)

## Organizer and attendee role checks — 2026-12-15

Used the installed Amplify skill’s migration and policy references. Applied the ninth local migration with `aws amplifygen3 local migration apply` and regenerated the public client types with `local gen-types`. The migration reused the organization role check inside the registration transaction and exposed a read-only role check using caller privileges for the browser. Public schema lint returned no findings. [Amplify local workflow](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html) · [Data API functions](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api-rpc.html)

The Data API test covered denied owner and delegated organizer registrations, attendance at another organization’s event, and an existing booking that could still be canceled after promotion. All 28 database scenarios across five suites passed in a sequential rerun. The browser test verified the public event’s organizer action and the attendee’s registration path on desktop and mobile. The initial browser run passed 45 checks and timed out in three desktop checks, which passed in a single-worker rerun. The two production-only checks were outside that live run. The AWS region remained `ap-southeast-2` and the migration ran locally.

## Local pilot email and demo rehearsal — 2026-12-15

Used the installed Amplify skill’s local migration and Mailpit guidance. Applied the tenth migration locally and regenerated the Data API types. The local mail worker validates the loopback Gen 3 stack, reads its Mailpit endpoint, and captures seat-offer and event-cancellation messages. The organizer’s event activity page reads one permission-checked database snapshot. [Amplify local development](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html) · [Mailpit Send API](https://mailpit.axllent.org/docs/usage/sending-messages/)

The focused seat integration suite passed all nine scenarios, including retry leases, suppressing the old offer on event cancellation, and denying another tenant access to the event snapshot. Across the local browser runs, event lifecycle, waitlist recovery, and the full Mailpit-to-QR journey passed on desktop and mobile. The mobile reruns passed after the browser tests switched to waiting for the document and checking the relevant controls. The production build, bundle check, 13 unit tests, and public schema lint passed. The GitHub destination was recorded as the local remote and was empty when checked. This work used the local stack in `ap-southeast-2`.

## Local verification · December 17

Read the installed AWS Amplify skill and its local backend, Auth reset, Data API and service-role guidance. Used local status, local run, local migration create and apply, local gen-types, local migration list and database lint. Reused existing Docker data. See [test results](TEST_RESULTS.md). No hosted activity, billing change, deployment or publication took place.
