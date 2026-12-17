# Feature inventory · 17 December 2026

Status describes local evidence. Fully functional means the stated scenario passed locally. Preview fixtures are confined to labeled sample surfaces. See [test results](TEST_RESULTS.md) for scope.

| Area | Status | Evidence and boundary |
| --- | --- | --- |
| Landing, simulator, calculator, header, deep links and themes | Fully functional | Chromium preview navigation, motion, responsive and recovery specs |
| Sample event gallery and organizer preview | UI only | Illustrative data, excluded from real analytics |
| Signup, verification, login, protected routes, profile, logout, recovery | Fully functional | Account test follows local Auth links from Mailpit and signs in with the new password |
| Device controls and preferences | Fully functional | Account test lists devices, revokes one and signs out others, reloads saved preference |
| Workspace administration | Fully functional | Owner creation, rename, account-ID membership, role change, removal and tenant denial |
| Email invitations | Partially functional | Owner issue and revoke, verified recipient acceptance, replay protection, seven-day expiry rule, local Mailpit. Expiry boundary and full UI acceptance need further coverage |
| Event wizard, saved drafts, edit, publication, pause, resume, cancellation | Fully functional | Persisted draft edit and publish, reload, deadline and stale revision tests. Unsaved fields have no automatic backup |
| Covers and unlisted events | Fully functional | Browser checks covered upload, replacement, removal and invalid type. Data API tests verified discovery exclusion and direct lookup. A shareable link provides visibility, not attendee authorization |
| Search and discovery | Partially functional | Title, city and category exercised. Page-size boundaries need dedicated tests |
| Registration, FIFO, expiry, cancellation, acceptance, decline | Fully functional | Data API concurrency tests and four-account idle rehearsal. Requires a running local worker for unattended promotion |
| Notifications | Partially functional | Read state persists. Feed count covers latest 50. Optional email and 24-hour reminders are opt-in. Full reminder timing matrix outstanding |
| Ticket, image and manual entry, duplicate admission | Fully functional | Ticket and admission tests cover replay, wrong event, permissions and revoked tickets |
| Camera and check-in history | Partially functional | Synthetic video and denial tested. Latest ten admission times, no named historical roster. Physical devices outstanding |
| Analytics, estimates and CSV | Fully functional | Cohort calculations and sample report reconciled. CSV includes summary and up to 12 recent and 12 upcoming rows. Forecast accuracy remains unmeasured |
| Hosted email, scheduling and Amplify hosting | Requires external configuration | No hosted verification |
| Automatic restoration of never-saved drafts, platform-wide audit log | Missing | Separate from saved server drafts and allocation history |

These checks cover selected workflows. Review [limitations](KNOWN_LIMITATIONS.md) before use.
