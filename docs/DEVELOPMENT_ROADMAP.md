# Development roadmap

| Phase | Deliverable and exit criteria |
| --- | --- |
| 0 | Verify tools and credentials, initialize local Gen 3, decide architecture and prepare scope, schema and operational docs. |
| 1 | Ship the responsive landing experience, isolated calculator and simulator, demo navigation and both workspace previews. Pass type, lint, browser and build checks. |
| 2 | Local implementation includes verified Amplify accounts, private profiles, organization membership, and cross-tenant Data API tests. |
| 3 | Local implementation includes tenant-scoped drafts, editing, publish/cancel, filtered public discovery, details, and live event policy tests. |
| 4 | Local implementation includes transactional registration, FIFO waitlists, timed offers, in-app alerts, a local expiry worker, and live concurrency and access tests. |
| 5 | Local implementation issues QR tickets at confirmation and supports organizer check-in, event-scoped authorization, and safe scan retries. |
| 6 | Local implementation includes organization-scoped occupancy, recovered seats, waitlist conversion and explainable forecasts with historical or adjustable assumed rates. |
| 7 | Local implementation includes browser resource restrictions, keyboard and axe coverage, concurrent write tests, JavaScript budgets and local recovery checks. |
| 8 | Local polish and end-to-end verification cover organizer onboarding, event publication, attendee waitlists and offers, QR check-in and analytics. Organizer pilot and deployment are separate checkpoints. |
| 9 | Prepare the local submission packet with a demo script, Builder Center article, cost report, and Amplify skill evidence for `#commercial-potential`. Public links, recording, and submission depend on the ship gate and authorization. |

The next milestone is validation with an organizer cohort. Deployment in `ap-southeast-2` requires AWS access and explicit approval.
