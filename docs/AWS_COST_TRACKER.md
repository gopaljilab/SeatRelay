# SeatRelay operating-cost report

**Updated December 15, 2026** · **Currency USD** · **Target Asia Pacific (Sydney), `ap-southeast-2`**

## Recorded local spend

| Period | Activity | SeatRelay AWS application resources created | SeatRelay cloud spend attributable to the activity |
| --- | --- | --- | --- |
| 2026-12-14 | Gen 3 initialization and read-only credential check, then Docker development | 0 | $0 |
| 2026-12-15 | Docker development, local Auth and PostgreSQL testing, browser rehearsal, and submission preparation | 0 | $0 |

The $0 record is based on the work performed and covers SeatRelay's local build. It excludes laptop hardware, power, and connectivity. Account-wide charges were outside this review. Hosted SeatRelay usage and invoices are still to be measured.

## Conditional hosted estimate

AWS lists Sydney among the available Regions for the new Amplify. SeatRelay targets **Amplify Basic at $0 per month**, pending account access. Basic includes hosting, PostgreSQL, authentication and the Data API within the plan’s limits. Most allowances are account-wide across Regions. On Basic, an allowance limit can pause usage and seven days without backend activity can pause the backend. A paused backend needs an explicit resume. [AWS regional availability announcement](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/) · [AWS Gen 3 pricing and spend limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html) · [AWS Amplify backend](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html)

The following is a planning scenario for a small four-event Bengaluru pilot. The inputs are assumptions for one calendar month before combining them with the rest of the account’s usage.

| Meter | Pilot assumption and calculation | Published Basic allowance |
| --- | --- | --- |
| App and backend | One app with one backend | Up to 25 apps and two backends |
| Build CPU | 8 builds × 4 minutes × 4 vCPUs ÷ 60 = **2.13 vCPU-hours** | 5 vCPU-hours, shared by builds and hosting compute |
| Build memory | 8 builds × 4 minutes × 8 GB ÷ 60 = **4.27 GB-hours** | 400 GB-hours, shared by builds and hosting compute |
| Data transfer out | 1,500 sessions × 2 MB, including frontend and API traffic = **3 GB** | 100 GB |
| CDN requests | 1,500 sessions × 40 CDN requests = **60,000** | 1 million |
| Backend compute | 16 active hours × 1 BCU = **16 BCU-hours**, including auth, API, polling and idle tails in the assumed active time | 100 BCU-hours per backend |
| Database storage | **0.10 GB** assumed for the pilot’s application, authentication and related database data | 1 GB per backend |

Under these assumptions the **Amplify plan component is $0 per month**. The table uses the published Basic allowances. Confirm actual build usage, outbound transfer, requests, backend compute and storage in Amplify before using this scenario as an operating forecast. [AWS Amplify pricing](https://aws.amazon.com/amplify/pricing/) · [AWS guidance on what each meter counts](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html#monthly-usage-allowances)

## Open cost items

- **Hosted offer expiry.** The checked-in worker uses the local database CLI. A hosted schedule and its authorized invocation still need design and measurement. If a schedule keeps a 1-BCU backend active continuously for 30 days, it could use **720 BCU-hours** before considering other activity. The estimate assumes bounded active windows. [Amplify PostgreSQL scheduling guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-postgres.html)
- **Other AWS charges.** A hosted scheduler, CloudWatch Logs, or a paid domain or DNS setup would need separate pricing if used. The pilot estimate covers the Amplify plan. [AWS pricing coverage and exclusions](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html#costs-covered-by-your-plan)
- **Real usage.** After authorized deployment, record the billing month, plan, Region, the six usage meters in the pilot table, and any separately billed services. Use the plan’s usage and billing records before updating the Builder Center article. [Amplify backend usage guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-capacity.html)

## December 17 local audit

No cloud resources were created for the audit. Attributable AWS application spend was $0. The new optional mail, thumbnail storage and worker design require revised metering in a future pilot. The earlier model is illustrative and excludes live message delivery, scheduling and monitoring.
