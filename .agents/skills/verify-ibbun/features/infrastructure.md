# infrastructure

`infra/` is the Terraform stack for the AWS side of ADR 0015, ADR 0017 and ADR 0018. Only the showcase stage (`infra/showcase`) is ported. See [`docs/infrastructure.md`](../../../../docs/infrastructure.md).

## Sub-features

- **The showcase stage** (`infra/showcase`, modules in `infra/modules`): CloudFront, the web bucket, the API Lambda behind an `AWS_IAM` function URL, Aurora DSQL with 7-day recovery, the migration role, the database cost emails, and SSM.
- **Build and deploy scripts** (`scripts/infra/`): `pnpm stack:build:api`, `pnpm stack:build`, `pnpm stack:deploy:web`.

- **Database choice** (`platform/db/src/target.ts`, #550): the migration, import, publish, generate, pool, seed and Learner commands and the local API and worker use a database on this machine unless `--online` is passed, and print `<command>: local|online (url without credentials)` first. Check: `DATABASE_URL=postgres://u:secret@example.com/db node platform/db/src/cli.ts` exits with `refusing to use non-local DATABASE_URL` and never prints `secret`. There are no tests on a DSQL cluster; the owner dropped them.

## How to get to it (user POV)

A Learner opens the stage's CloudFront URL (`terraform output url` in `infra/showcase`) and uses the app as everywhere.

## Driving it with Playwright

Needs a deployed showcase stage and AWS credentials. Open the output URL, check `/api/health` returns `{"ok":true}`, and that a client route such as `/learn` returns the app.

## Gotchas

- After an apply, check: `aws dsql get-cluster --identifier <id>` shows deletion protection and `recoveryPeriodInDays: 7`; `aws budgets describe-notifications-for-budget` shows $5 and $10 on `ibbun-showcase-database`; `/api/health` and a sign-up succeed, which proves the app signs in; a second `pnpm db:migrate --online` says `database is up to date`. Applied on 2026-12-30: protection, recovery and both budget alerts were confirmed. The first `db:migrate --online` takes many minutes and prints nothing until it ends, because DSQL builds each index as a job; follow it in `sys.jobs`.
- CloudFront signs requests to the function URL, and AWS then leaves out `requestContext.authentication`. The first deploy answered 400 to every `/api` request because the event schema required it.
- There is no local emulator. Locally the app runs on `docker compose`.
- The schedules, imports and SES are not in Terraform. The queue, worker and Sudachi are (`infra/modules/stories`, `infra/modules/sudachi`). `bash apps/worker/smoke/smoke.sh` runs the worker's zip against a local database, queue and Sudachi with stubbed models, and ends with `Batch Text shown`.
- The project may run 10 Lambda functions at once in all, so the worker is capped by its event source (2), not by reserved concurrency, which Lambda would refuse.
- The showcase worker loads only `content-generation` and `content-approval`, so an import job ends in the dead-letter queue there.
- The API answers every error as `{ message }`. A body over 1 MiB gets 413 and a body that is not `application/json` gets 415, before any route runs. The Lambda entry answers 400 to an event that is not a function URL payload 2.0, and `API_PORT`, `DATABASE_URL`, `APP_URL` and `SHOWCASE` are parsed at startup, so a malformed value stops the process.
- After a deploy, open `/reading` as a guest too, not only `/api/health`: `reading` builds its own settings from `process.env`, and on 2026-12-30 it answered 500 because the SSM secrets were not there. `apps/api/src/lambda-secrets.test.ts` covers it.
- `pnpm content:import --online` from a laptop is too slow for a first load: 949 Words in 5.5 minutes on 2026-12-30, because it makes one round trip per statement. The first load was instead copied from a checked local database in batches of 500 to 1,000 rows, in minutes.
