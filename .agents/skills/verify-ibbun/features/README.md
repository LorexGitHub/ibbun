# ibbun verification map

The maintained source for verifying what ibbun's Learners and admins can do. One file per slice, plus the shell. Read this index, then the slice's file, before driving the app with [`../SKILL.md`](../SKILL.md).

## Baseline preconditions

- The stack was started by `verify.sh up` on the branch under test, from an empty `ibbun-verify` database.
- `verify.sh doctor` reports every line `ok` and the PR head commit.
- No Learner exists yet. Journeys that need one create it through sign-up (account slice) and confirm the mail in Mailpit.

## Driving conventions

- Start each file from the baseline unless its preconditions say otherwise.
- Locate by role and accessible name, never by CSS position.
- Commands are literal; `verify.sh` means `.agents/skills/verify-ibbun/scripts/verify.sh`.
- Use the terms in [CONTEXT.md](../../../../CONTEXT.md): Learner, Study Item, Review, Mastery.

## Proof and skip reporting

- Capture the action and the resulting state, under `target/verify/evidence/<slice>/`.
- UI proof is a screenshot plus an ARIA snapshot (`verify.sh shot`).
- Mutations also need a second, read-only view of the stored value: reload the page, another screen, or a `psql` query.
- Report an unreachable step with the command tried and the missing precondition. A step skipped is not a step verified.

## Feature entry contract

Each file has an H1, one paragraph of user-visible behaviour, then exactly these H2s in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright` (starting with `Preconditions:`, then labelled bullets pairing an action, a command and an observable result), `Gotchas`. A slice not built yet keeps the empty headings and says *Not built yet*.

## Features

- [App shell](./shell.md): layout, nav, home fallback, API health. Built.
- [infrastructure](./infrastructure.md): the Terraform showcase stage in `infra/`. Needs a deployed stage.
- [learning-path](./learning-path.md): core Learning Path, seed and active Tracks. Core only; journeys arrive with learn and browse.
- [learn](./learn.md): Learn batches, lesson, quiz, Batch Text. Not built yet.
- [reviews](./reviews.md): Review session, Wrap-Up, Ghosts. Built.
- [cram](./cram.md): practice without changing Mastery. Built (needs the account slice to log in).
- [placement](./placement.md): per-level tick-list making items Known. Built.
- [browse](./browse.md): the Library of Grammar Points: level list with Mastery, search, item pages. Rebuilt for the pivot (#363).
- [reading](./reading.md): Reading Passages, Batch Text episodes, Practice Texts. Not built yet.
- [dashboard](./dashboard.md): due counts, Mastery by level. Not built yet.
- [account](./account.md): sign-up, verify, login, reset, sessions, deletion, preferences. Built.
- [content-graph fixture](./content-graph-fixture.md): hand-made N5 dev/test graph and its loader. Built.
- [import](./import.md): admin Import Runs and reports, scheduled JMdict refresh, staleness alarm. Built.
- [content-generation](./content-generation.md): admin Generation Requests and Runs. Not built yet.
- [content-approval](./content-approval.md): admin checks, reviewer agent, queue. Built (review job needs Sudachi and an LLM key).
- [credits](./credits.md): the public Credits page, its sources and level note. Built.

## Core modules without screens

- `core/progress` (Review log, Scheduler, Mastery, Known, Introduced): no Learner journey of its own. Its proof is the contract tests in `core/progress/src/tests/progress.contract.ts`, run against Postgres and the fake (`pnpm test:packages`). The `learn`, `reviews`, `placement` and `dashboard` journeys exercise it through their screens.
- `core/progress` (the Review log, Batch Text and Practice Text records, when a Batch Text was read and so which are Unread, Lookups, their rolling 24 h counts, `isLevelCleared` and the recorded first clear of a level): no Learner journey of its own. Its proof is the contracts in `core/progress/src/tests/` (`texts`, `lookups`, `cleared-levels`; Postgres and the fake) and `core/progress/src/rules.test.ts`. The `learn`, `reading` and `dashboard` journeys exercise it through their screens.
- `core/content-graph` reads and authoring (Study Item pages, Reading Passages, search, the Learning Path's items, Kanji facts for the Japanese Explanation check, Words as dictionary data through `ContentGraph.word`, Suspension, and `Authoring.checkMatcherRule` against a Grammar Point's own approved Sentences): no Learner journey of its own. A Grammar Point is Suspended until it has an approved Example (ADR 0028). Its proof is the contract tests in `core/content-graph/src/content-graph.test.ts`, `core/content-graph/src/path-items.test.ts` and `core/content-graph/src/authoring/authoring.test.ts`, run against Postgres and the fake (`pnpm test:packages`). The `browse`, `reading` and `content-approval` journeys exercise it through their screens. The grammar-only pivot (#342, ADR 0019) is under way: Kanji, Word and Listening Clip Study Items still exist until their callers move off them.
- `platform/db` (the migration runner, transactions and the `ibbun_app` role): no Learner journey of its own. Its proof is `platform/db/src/*.test.ts`, on PGlite or, with `TEST_DATABASE_URL`, on a Postgres server, which also runs the tests with real clashes between connections. `migrate.test.ts` loses the connection at every query of a migration and runs it again, and runs this repository's migrations under a stand-in for DSQL's transaction rules (`platform/db/src/tests/unreliable-pool.ts`); the stand-in is not DSQL. To check by hand: `pnpm db:migrate` on an empty database lists every migration, a second run prints `database is up to date`, `public.ibbun_migration_progress` and `public.ibbun_migration_lock` are empty, and `UPDATE` or `DELETE` on `progress.reviews` or `content_graph.approval_decision` fails with `append-only`.
- `platform/jobs` (the job queue): SQS, with ElasticMQ from `compose.yaml` locally. Its proof is `platform/jobs/src/jobs.test.ts`, run against ElasticMQ on `http://localhost:9324`: a queued job runs and is deleted, a failing job is delivered again and reaches `ibbun-jobs-dead-letters` on its third receive, crons fire in-process, and the Lambda handler reports only the failed records. To watch the local queue: `curl -s "$JOBS_QUEUE_URL?Action=GetQueueAttributes&AttributeName.1=All"`.
