# Sold out, still empty: what we built to give the next attendee a seat

**SeatRelay · AWS Amplify Your Ideas · `#commercial-potential`**

A developer meetup can fill every registration slot and still have empty chairs when the first talk starts. Someone’s plans changed. Someone else would have taken their place. The organizer might know both things and still have no reliable way to move the seat from one person to the other before doors open. That handoff is the problem we built SeatRelay to solve.

We’re starting with Bengaluru’s developer communities, college clubs, hackathons, and workshop organizers. A venue has a fixed capacity, and organizers need to make good use of it without adding more work at the door. SeatRelay gives an organizer one place to publish an event, manage registrations, and see what happened to seats that became available. An attendee can discover an event, see their place in line, accept a timed in-app offer, and open a QR ticket once confirmed.

## The moment that changed the design

The design came down to a question about the chair itself. Who has a claim to it while someone considers an offer? If a cancellation opens a seat and the seat appears available to everyone while the offer is active, the system can promise the same chair twice. We made each active offer reserve one place against the venue’s capacity.

That decision moved the authority for reservations into PostgreSQL. SeatRelay takes a lock on the event row before making a reservation decision. A cancellation releases capacity and offers it to the first eligible person in queue order within the same transaction. The offer holds the seat for up to 15 minutes, capped by the organizer’s confirmation deadline. Acceptance turns the hold into a confirmed registration. Expiry gives the next eligible attendee their turn. The local worker keeps that process moving when nobody has the page open.

Check-in follows the same thinking. A QR code is a private ticket credential. An authorized organizer verifies it for a specific event, and a second scan returns the original admission. That matters when a scanner hesitates or two volunteers try to check in the same person. The connected browser test follows one seat from event creation through a cancellation, an accepted waitlist offer, and exactly one admission.

## What Amplify made practical

We used the official AWS Amplify skill in the Agent Toolkit to set up Gen 3 and run the full stack with `aws amplifygen3 local run`. The command starts PostgreSQL, authentication, the Data API, and the frontend on the local machine. We could verify account emails in Mailpit, apply versioned SQL migrations, generate client types, and inspect policy behavior through the same Data API used by the React app. [Amplify local development workflow](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html)

Our tip for other builders is to test each protected feature with two organizations before building the dashboard around it. Try the same event in the owning organizer’s session, a different organizer’s session, and a signed-out browser. Local Amplify let us test those roles against actual row-level security policies. We also exercised concurrent attempts for the last seat and repeated QR scans, because those transitions are hard to reason about by clicking through one browser in sequence. [Amplify row-level security guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html)

## What we would measure next

Our reports distinguish a recovered seat, which is an accepted waitlist offer, from a recovered attendee who actually checks in. For a Bengaluru pilot, we’d track the share of offered seats accepted, recovered attendees who checked in, the time from cancellation to acceptance, and the organizer’s time spent on the waitlist. We’d start with a few events that already fill up and use those measurements to find out whether organizers would pay for the workflow. The current demos use synthetic events. We have yet to measure real attendance gains or willingness to pay.

If we started again, we’d bring venue volunteers into the first test session, before building the dashboard. A simulated camera can catch decoding failures and duplicate scans. A rehearsal on organizers’ phones, in venue lighting, would tell us where people lose time when there’s a queue waiting at the door.

## What it costs

Local development used the Docker stack and created no AWS application resources, so the recorded SeatRelay cloud spend for this build is USD $0. We haven’t measured a hosted operating cost. The intended deployment is Amplify Basic in `ap-southeast-2`, subject to account access. AWS lists Basic at USD $0 per month for hosting, database, authentication, and the Data API within the plan’s allowances. The hosted expiry scheduler still needs a decision and a cost check. The local worker’s behavior is one of the things we would validate before relying on timed offers in a hosted pilot. [Amplify pricing and spend limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

## Project links

- Live Amplify app — [add the verified public URL]
- Source code — [SeatRelay on GitHub](https://github.com/gopaljilab/SeatRelay) (destination for the public source release)
- Demo video — [add the public video URL]
