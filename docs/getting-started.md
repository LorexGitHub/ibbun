# Getting started

How to run ibbun on your machine, load content and log in.

## Requirements

Node 24+, pnpm 12 and Docker. If you don't have pnpm, run `npm install -g pnpm@12` (Node 25 and later no longer include `corepack`). The commands work the same in PowerShell, bash and zsh.

## Run it

```sh
pnpm install
cp .env.example .env          # every script reads it; no need to load it into your shell

docker compose up -d          # Postgres, Sudachi and Mailpit
pnpm db:migrate
pnpm --filter @ibbun/learner seed               # the two dev accounts
pnpm --filter @ibbun/content-graph seed:fixture # a small N5 content graph to study
pnpm dev
```

If `pnpm db:migrate` says the database was built by migrations that a new baseline replaced, it predates December 2026 and was left as it was. Create an empty database (`docker compose exec postgres createdb -U ibbun ibbun_new`), put its name in `DATABASE_URL`, and run the commands above again.

The first `docker compose up` builds the Sudachi image, so it takes a few minutes. You can run the seed commands again safely. `pnpm dev` also starts the background worker.

| What        | Where                   |
| ----------- | ----------------------- |
| Web app     | http://localhost:5173   |
| API         | http://localhost:3000   |
| Mail inbox  | http://localhost:8025   |

## Dev accounts

The passwords come from `.env`.

| Account                 | Password              | Role                                      |
| ----------------------- | --------------------- | ----------------------------------------- |
| `learner@ibbun.test`    | `learner-password`    | Learner                                   |
| `supervisor@ibbun.test` | `supervisor-password` | Supervisor: also sees Approval and Import |

## The real content

The fixture has only a few items. To study the real content, skip `seed:fixture` and import every upstream dataset (JMdict, KANJIDIC2, Tatoeba and the JLPT lists):

```sh
pnpm content:import
```

The fixture and the real content can't share a database, because the fixture uses the real Kanji and Words under other ids. The command refuses to run on a database that has the fixture.

It runs each import in order, then the grammar seed, the derived links, the levels and the matchers, and prints one line per step. The first run downloads a few hundred megabytes into `data/import-raw` and takes a while. Running it again is safe: it skips a dataset whose upstream version hasn't changed, and it resumes a run that stopped half way. Only one import runs at a time: a second is refused and told which machine is running it. After a crash, wait up to 5 minutes before you start again.

To generate a level's content, start the worker and run:

```sh
pnpm content:generate --level N5 [--learner <id>] [--points 20] [--clips 10] [--texts 10]
```

It opens every Generation Request the level still lacks and prints how many it opened per kind. The first run opens the Grammar Point fields. Once you have reviewed and approved those points, run it again for their Examples, explanations and dialogues, and, with `--learner`, that Learner's Batch Texts. A rerun never opens a request twice. For a small set, `--points 20` keeps the Grammar Point stages to the level's first 20 points.

## Which database a command uses

Every command that opens a database uses a local one and prints which before it writes, without the user name or password:

```
content:import: local (postgres://localhost:5432/ibbun)
```

`pnpm content:samples` adds only the two sample stories that guests read on the showcase. `content:import` adds them too.

To work on the online database, point `DATABASE_URL` at it and add `--online`, for example `pnpm content:import --online` or `pnpm --filter @ibbun/api start --online`. A URL on another machine without `--online` is refused, so a leftover variable cannot select it. `pnpm content:publish --online` reads the local `DATABASE_URL` and writes `TARGET_DATABASE_URL`, but refuses a database that had its own import, such as the showcase ([infrastructure.md](infrastructure.md#how-content-reaches-the-showcase)).

## Optional settings

| Variable                                    | What it does |
| ------------------------------------------- | ------------ |
| `ANTHROPIC_API_KEY`                         | Turns on content generation and approval (an `ant auth login` profile works too). Without it those jobs fail, but you can still study the seeded content. |
| `LLM_GENERATOR_MODEL`, `LLM_REVIEWER_MODEL` | Override the defaults, `claude-sonnet-5-5` and `claude-opus-5-5`. |
| `DAILY_TOKEN_BUDGET`                        | The daily token cap for generation. The default is 2,000,000. |
| `SUPERVISOR_EMAIL`                          | `seed` makes this account a Supervisor. |

## Everyday commands

| Command          | What it does |
| ---------------- | ------------ |
| `pnpm test`      | Runs every test. Database tests use in-process PGlite, so Docker isn't needed. |
| `pnpm typecheck` | Type-checks the whole repo. |
| `pnpm e2e`       | Runs the Playwright end-to-end tests. Needs Postgres up, migrated and seeded. |
| `pnpm depcruise` | Checks the import rules between packages. |

## Making the README video

The video is artwork, not app code, so its source is not on `main`. The source and the steps to render it are in [the commit that made it](https://github.com/LorexGitHub/ibbun/tree/8804e89b811c6653c2be58d896576a210897238a/assets/showcase/film).
