# AWS Amplify Gen 3 setup

The local `seatrelay` application was generated with `aws amplifygen3 local init --type fullstack --app seatrelay`. The `amplify.jsonc` file configures the Vite build, SPA fallback, and email/password sign-in with required email verification. The CLI installs the Gen 3 client packages and generates gitignored machine state and secrets.

```bash
npm ci
aws amplifygen3 local run
aws amplifygen3 local status
```

Run `local status` in a second terminal. The backend container serves Postgres, the Data API and email/password auth. Mailpit captures local email. Use the frontend port chosen by the CLI. It injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` into Vite and configures the matching trusted origins for the local run. Keep local endpoint overrides out of the shell environment that launches the official workflow.

```bash
aws amplifygen3 local db query 'select 1 as ready'
aws amplifygen3 local migration list
aws amplifygen3 local db lint --schema public,seatrelay_private --fail-on warning
```

The first run pulls the signed AWS local image and Mailpit. Restart Docker Desktop if the CLI cannot connect to its daemon. The local database, console and gateway ports are loopback-only. `local run` applies the ordered migrations on startup. While the stack is running, use `aws amplifygen3 local migration apply` to apply a new migration and `aws amplifygen3 local gen-types --output-file src/lib/database.types.ts` to regenerate client types. Restart auth with `aws amplifygen3 local stop` and `aws amplifygen3 local run` after changing its configuration. `local stop` preserves the database volume.

For an account test, sign up in SeatRelay, open the verification link from the Mailpit URL in `local status`, then sign in. Organization owners add team members by their account IDs once those members have opened their profile.

Run `npm run local:seat-worker` in a second terminal to process expiring offers and confirmation deadlines every five seconds. It checks for the loopback Amplify stack and uses its local database CLI. `npm run local:seat-worker -- --once` runs one sweep. Stop the worker with Control-C when finished. Amplify Gen 3 scheduling for a hosted environment would run outside the backend and is separate from local operation. [Amplify PostgreSQL scheduling guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-postgres.html)

## Preview event email locally

Copy the loopback frontend URL printed by `local run`. In another terminal, run the Mailpit worker with that URL. The value below is the port used by this checkout. The worker reads the local Mailpit URL from Gen 3 status. [AWS local email guidance](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-auth.html) · [Mailpit API](https://mailpit.axllent.org/docs/api-v1/)

```bash
SEATRELAY_LOCAL_APP_URL=http://localhost:5174 npm run local:mail-worker
```

Use `-- --once` to process one batch, or `-- --once --event=<uuid>` to limit a rehearsal to one event. The worker delivers captured seat offers and cancellation notices to Mailpit. It rechecks active offers at claim time and skips expired, revoked, or resolved offers. Each job has a claim lease and bounded retry delays. A failure between Mailpit accepting a message and the database recording it can result in a duplicate preview. Hosted scheduling and real-inbox delivery require a separately approved integration.

## AWS account status

A read-only STS identity verification succeeded. The CLI's configured region is `ap-southeast-2`, which is the future deployment target. The user reported the cloud service error “The AWS Access Key Id needs a subscription for the service.” Gen 3 cloud access and deployment in Sydney require separate verification when cloud work is authorized. The app currently relies on environment-provided endpoints and has no hard-coded cloud region or backend URL.

AWS lists Sydney as an available Gen 3 Region. The account’s subscription access is still the open cloud check. [AWS Amplify availability announcement](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

[Amplify user guide](https://docs.aws.amazon.com/amplify/latest/userguide/) · [Official local workflow](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html) · [AWS Amplify skill workflow](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html) · [Amplify backend](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html)
