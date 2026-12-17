# Local verification · 17 December 2026

Starting revision 9b3c4e8 on main. Figures describe local runs only. The Playwright profiles are Chromium desktop and emulated Pixel 7.

| Check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Vitest across four files | 17 | 0 | 0 |
| Local Node integration runner including parent tests and transport adapter | 38 | 0 | 0 |
| Production preview desktop | 18 | 0 | 7 |
| Production preview mobile | 18 | 0 | 7 |
| Connected desktop | 24 | 0 | 1 |
| Connected mobile | 24 | 0 | 1 |
| Reduced-motion width checks across 24 routes | 192 | 0 | 0 |

Preview skips backend-only cases. The connected suite skips one preview-only CSP test per profile. The additional width script checked document overflow, redirects, console errors and uncaught page errors at 320, 375, 390, 430, 768, 1024, 1440 and 1920 pixels. It does not detect every clipped element or visual overlap.

Clean install reported zero known npm vulnerabilities. Lint, strict typecheck, build and bundle checks passed. Entry and largest chunk measured 451,474 bytes, entry gzip 136,184 bytes. Public SQL lint returned no warnings. Private lint retains four intentional no_api_grant findings on signing key, mail queues and invitations. Private grants remain restricted. All 17 migrations applied, zero pending.

## Reproduce

Use local Docker and the AWS Amplify CLI. Reuse an existing healthy stack. Only run local run when the trusted dev server is missing. Replace 5174 with the actual trusted port. Keep independent background consumers stopped during the ordinary transaction and browser suites, which control delivery timing themselves.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:bundle
env -u SEATRELAY_TEST_URL npm run test:e2e
aws amplifygen3 local status
aws amplifygen3 local run
# In a second terminal
aws amplifygen3 local migration list
aws amplifygen3 local db lint --schema public --fail-on warning
aws amplifygen3 local db lint --schema seatrelay_private
npm run test:local
SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e -- --workers=3
SEATRELAY_TEST_URL=http://localhost:5174 node scripts/check-layout.mjs
SEATRELAY_LOCAL_APP_URL=http://localhost:5174 node scripts/rehearse-notices.mjs
```

## Unattended recovery

Run the following in three terminals. The worker commands invoke the same Node entry points used in the rehearsal. These workers process eligible local jobs across the local stack. Use an isolated development database.

```sh
npm run local:seat-worker
SEATRELAY_LOCAL_APP_URL=http://localhost:5174 npm run local:mail-worker
SEATRELAY_TEST_URL=http://localhost:5174 SEATRELAY_IDLE_REHEARSAL=1 npx playwright test local-journey --project desktop
```

The separate real-time test uses signup and Mailpit verification for one owner and three guests. A cancels. B receives the first in-app offer and email. With the application pages navigated away, a one-minute hold expires. The worker promotes C, who accepts and presents the QR ticket. One check-in is recorded and the repeat returns the prior receipt. Capacity 1, confirmed 1, checked in 1, recovered 1, available 0, active offers 0 and duplicate admissions 0. The flow also exercises pause, resume, reload, CSV, tenant isolation and selective cancellation mail. Fixture cleanup runs in finally.

## Failures investigated

The initial connected suite had 46 passes, two checkbox failures and two skips. The fixed checkbox now shows the pending selection. Earlier targeted tests filled the old sign-in email before React navigation completed. The reset test now waits for the correct heading. A repeated idle rehearsal revealed two legitimate activity rows matching one locator. The assertion now checks the exact number of rows and their visibility. The layout script recognizes the intended How it works anchor redirect. No production emails, remote account changes or deployments were exercised.

The final idle rehearsal passed on desktop in 1.8 minutes with all four accounts cleaned up. A separate notice rehearsal passed for owner invitation mail, verified acceptance, unlisted registration, inbox privacy, confirmation mail and one reminder across two consecutive signed maintenance runs at the 24-hour threshold. The full connected run preceded the stricter activity-row locator in the optional rehearsal. Stop the running background workers before independently rerunning fixture suites.
