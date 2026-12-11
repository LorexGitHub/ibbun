<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="ibbun icon">
</p>

<h1 align="center">ibbun</h1>

<p align="center">
  Learn Japanese grammar for the JLPT, N5 to N1, and read it in whole texts.
</p>

<p align="center">
  <a href="assets/demo.mp4"><img src="assets/demo.gif" width="100%" alt="ibbun in 40 seconds: a learner meets a word in a real sentence on day 1, types it from memory on day 3, keeps a 15-day streak, and reads the sentence on their own"></a>
</p>

ibbun teaches JLPT grammar and texts: Grammar Points through real example sentences on a spaced-repetition schedule, then a whole text after every batch that uses them. The texts grow longer as you progress and tell a continuing story. The suggested order is only a guide, so you can start any Grammar Point whenever you like.

ibbun is a side project and a working showcase, still under construction. [docs/screens.md](docs/screens.md) lists what each screen does and which ones are still being redesigned.

## Run it

You need Node 24+, pnpm 12 and Docker.

```sh
pnpm install
cp .env.example .env
docker compose up -d
pnpm db:migrate
pnpm --filter @ibbun/learner seed
pnpm --filter @ibbun/content-graph seed:fixture
pnpm dev
```

Open http://localhost:5173 and log in as `learner@ibbun.test` / `learner-password`. [docs/getting-started.md](docs/getting-started.md) covers importing the full dictionaries, the optional settings and the test commands.

## Code

A modular monolith: a small core with self-contained feature slices on top.

```
apps/       web (Vite + React), api (Hono), worker. Shells only.
core/       the shared domain: content graph, progress, learning path, learner
platform/   plumbing: db, jobs, auth, mail, ui, nlp, tts, llm
slices/     one folder per feature: learn, reviews, cram, ...
```

## Docs

- [Getting started](docs/getting-started.md): setup, real content, settings and commands
- [Screens](docs/screens.md): what each screen does and its state
- [Architecture](docs/architecture.md): slices, core modules and the dependency rules
- [Glossary](CONTEXT.md): what a Study Item, Example or Active Level means here
- [Decisions](docs/adr/): the ADRs
- [Build plan](docs/build-plan.md) and [licensing](docs/licensing.md)

Most of ibbun is built by AI agents, one issue per slice. Agents start with [CLAUDE.md](CLAUDE.md).
