# Product requirements

See the [MVP Technical PRD](MVP_TECHNICAL_PRD.md) for the implemented scope, API, and recorded verification.

SeatRelay helps organizers turn cancellations and unanswered confirmations into attended seats. The first market is Bengaluru technology meetups, college hackathons, workshops and conferences where seat demand regularly exceeds venue capacity.

## Users and jobs

| User | Job |
| --- | --- |
| Organizer | Set a venue limit, publish the event, understand which seats are at risk, and admit attendees quickly at the door. |
| Attendee | Find an event, secure a place or join a fair queue, respond to time-limited offers, and access a ticket. |

Start with small teams managing recurring capacity-constrained events. A possible commercial pilot is an organizer subscription for recurring events and recovery reporting. Pricing, willingness to pay, and customer demand require validation.

## MVP acceptance criteria

| Area | Acceptance criterion |
| --- | --- |
| Accounts and organizations | A visitor can sign up, verify email and sign in. A signed-in attendee can read their own private records. An organizer can manage events only for organizations in which they have permission. |
| Events | Authorized organizers create drafts, set positive capacity and registration and confirmation deadlines, then publish or cancel. Anonymous visitors can discover published public events. |
| Registration | One registration per attendee per event. Retried requests return the same decision. A concurrent burst cannot reserve more seats than the published event capacity. |
| Waiting list and offers | When full, join the queue. A cancellation or expiry causes the next eligible attendee in FIFO order to receive a time-limited offer, holding capacity until acceptance or expiry. Each transition is auditable. |
| Ticket and check-in | Confirmation issues one opaque ticket. An authorized organizer can redeem it once. Duplicate scans return the original accepted check-in. |
| Reporting | Distinguish reserved, checked-in and recovered seats. Show recorded occupancy for events that started at least 24 hours ago and an assumption-labeled forecast when history is insufficient. |
| Phase 1 | A visitor can explore the simulator, use the impact calculator, discover sample events and navigate both responsive workspace shells. Sample data and unavailable actions are labeled. |

## Measurement

For the pilot, compare actual occupancy and no-show rates per event with comparable past events. Measure how many attendees who received a recovered seat ultimately checked in, and the median time from release to acceptance. Keep accepted reassignment and check-in counts separate. Phase 1 examples model outcomes and supply no evidence of actual impact.

## Deferred

Platform administration, automated overbooking, paid infrastructure, external email notifications and machine learning are outside the initial MVP. Phase 2 delivers verified accounts, private profiles and owner-managed tenants. See the [roadmap](DEVELOPMENT_ROADMAP.md) for phase gates.
