# infrastructure

`infra/` is the Terraform stack for the AWS side of ADR 0015, ADR 0017 and ADR 0018. Only the showcase stage (`infra/showcase`) is ported. See [`docs/infrastructure.md`](../../../../docs/infrastructure.md).

## Sub-features

- **The showcase stage** (`infra/showcase`, modules in `infra/modules`): CloudFront, the web bucket, the API Lambda behind an `AWS_IAM` function URL, Aurora Serverless v2 and SSM.
- **Build and deploy scripts** (`scripts/infra/`): `pnpm stack:build:api`, `pnpm stack:build`, `pnpm stack:deploy:web`.

- **Database choice** (`platform/db/src/target.ts`, #550): the migration, import, publish, generate, pool, seed and Learner commands and the local API and worker use a database on this machine unless `--online` is passed, and print `<command>: local|online (url without credentials)` first. Check: `DATABASE_URL=postgres://u:secret@example.com/db node platform/db/src/cli.ts` exits with `refusing to use non-local DATABASE_URL` and never prints `secret`. There are no tests on a DSQL cluster; the owner dropped them.

## How to get to it (user POV)

A Learner opens the stage's CloudFront URL (`terraform output url` in `infra/showcase`) and uses the app as everywhere.

## Driving it with Playwright

Needs a deployed showcase stage and AWS credentials. Open the output URL, check `/api/health` returns `{"ok":true}`, and that a client route such as `/learn` returns the app.

## Gotchas

- Aurora DSQL is decided ([ADR 0030](../../../../docs/adr/0030-aurora-dsql-as-the-one-online-database.md)) but not built. Terraform still describes Aurora Serverless v2 until #551, so do not deploy the stage to verify it.
- There is no local emulator. Locally the app runs on `docker compose`.
- The jobs side (queue, worker, schedules, Sudachi, imports, SES) is not in Terraform yet.
- The API answers every error as `{ message }`. A body over 1 MiB gets 413 and a body that is not `application/json` gets 415, before any route runs. The Lambda entry answers 400 to an event that is not a function URL payload 2.0, and `API_PORT`, `DATABASE_URL`, `APP_URL` and `SHOWCASE` are parsed at startup, so a malformed value stops the process.
