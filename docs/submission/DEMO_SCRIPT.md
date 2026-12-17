# SeatRelay demo script

**Target cut** 2 minutes 45 seconds · **Category** `#commercial-potential`

## Narration and shot list

| Cut | What to show | Narration |
| --- | --- | --- |
| 0:00–0:17 | Open the landing page. Show the numbered seat map, then cut to the real event with a **Local demo · synthetic accounts** caption. | “A meetup can sell out and still leave someone at the door staring at an empty chair. SeatRelay puts canceled seats back to work. We built it for the AWS Amplify Your Ideas Competition.” |
| 0:17–0:37 | In the organizer workspace, show the one-seat meetup draft, click **Publish event**, and open the public event page. | “For this demo, the meetup has one seat. The organizer sets the venue capacity and deadlines, then publishes. Attendees can find the meetup and register from its public page.” |
| 0:37–0:58 | Switch between the first attendee’s confirmation and the second attendee’s queue position. | “Asha gets the seat. Ravi is next in line. PostgreSQL locks the event while it allocates each registration, so two people asking for the same last seat can’t both get it.” |
| 0:58–1:23 | Cancel Asha’s registration. Show the organizer’s activity and Ravi’s in-app notification. | “Asha’s plans change. Her cancellation releases the seat and SeatRelay holds it for Ravi, the first eligible person on the waitlist. His in-app offer has a deadline. If he misses it, the next person gets a turn.” |
| 1:23–1:45 | Follow **View current offers**, click **Accept seat**, then **Open digital ticket**. Show the resulting QR card with its scannable content masked in the cut. | “Ravi accepts, his registration becomes confirmed, and his ticket is ready. The same seat has gone from confirmed, to held for the waitlist, to confirmed again without asking the organizer to reconcile a spreadsheet.” |
| 1:45–2:08 | Open organizer check-in for that event. Use **Open QR image**. Scan the same ticket again and show **Already checked in** with the count still at one. | “At the door, the organizer scans the QR. The first scan records an admission. A repeat scan shows the original check-in and leaves the count at one.” |
| 2:08–2:29 | Open live Event analytics. Show **Recovered seats**, **Recorded check-ins**, and **Waitlist conversion**, with a **Synthetic event** caption. | “The report shows one recovered seat and one check-in for this example. We can follow a recovered seat all the way to attendance. When an event has too little history, the forecast shows the assumption behind its estimate.” |
| 2:29–2:45 | End on SeatRelay and Commercial Potential. Briefly show the sanitized Amplify proof. | “Amplify Gen 3 runs sign-in, PostgreSQL, and the Data API in our local demo. We’re starting with developer meetups and college events in Bengaluru. SeatRelay gives the next person a fair chance to attend.” |

## Local rehearsal

Use the [local setup guide](../AWS_SETUP.md) to start the official stack and offer worker. Start the Mailpit worker if you want to show a seat-offer email preview. Use three isolated browser profiles for the organizer, Asha, and Ravi. Sign in before capturing. If creating recording accounts, use fictional details and verify with local Mailpit away from the recording.

1. Make a **Bengaluru Dev Meetup · Demo** draft in its own organization. Set capacity to **1**, start three hours ahead, close registration in one hour, and set the confirmation deadline in two hours. Use the event's time zone when entering times.
2. Publish during the take. Register Asha, then Ravi. Cancel Asha’s confirmed registration and open Ravi’s notification or wait for the offers view to refresh. Accept before the deadline.
3. Open Ravi’s ticket and capture a temporary local image of the QR for the check-in shot. Import it twice in the organizer’s event-scoped check-in view. Frame the confirmation and admission count. Mask the QR and manual code in any exported footage.
4. Refresh analytics and show one recovered seat and one recorded check-in. Use **Recorded check-ins** for this upcoming event. The aggregate **Recorded occupancy** rate uses events that started at least 24 hours ago. Use the sample dashboard only if the shot is explicitly labeled illustrative.
5. For a retake, use a fresh draft and new links. The application preserves completed cancellations and admissions. Leave credentials, verification emails, raw traces, and unrelated tabs outside the recording.

The existing browser journey rehearses the same sequence with disposable fixtures that it removes after the test. This command runs the desktop version with a visible browser. Use the frontend URL printed by your local stack.

```bash
SEATRELAY_TEST_URL=http://localhost:5174 npm run test:e2e -- local-journey --project=desktop --headed --workers=1
```

## Video description draft

```text
#AWSAmplifyCompetition
SeatRelay gives canceled seats to the next eligible person in line and helps organizers see which recovered seats turn into check-ins.

Category: #commercial-potential
This demo shows the local Amplify Gen 3 build with synthetic event data.
Live app: [add verified public app URL]
Source code: https://github.com/gopaljilab/SeatRelay
```

Target the 2:45 cut and verify that the exported video stays under three minutes. Retain the spoken competition mention and the opening hashtag. Use original or permitted visuals and audio. The eligible public hosts are YouTube, Vimeo, Facebook Video, and Youku. [Official competition rules](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas?tab=rules)
