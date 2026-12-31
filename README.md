<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="ibbun icon">
</p>

<h1 align="center">ibbun</h1>

<p align="center">
  Learn Japanese grammar for the JLPT, N5 to N1, and read it in whole texts.
</p>

<p align="center">
  <a href="assets/demo.mp4"><img src="assets/demo.webp" width="100%" alt="ibbun in 43 seconds: a box of karuta cards opens onto a tatami room, a story is written from five grammar cards, three words are looked up in it, a lesson card turns over, a card fills the gap in a sentence, and five cards show progress from N5 to N1"></a>
</p>

ibbun teaches JLPT grammar like a game of [karuta](https://en.wikipedia.org/wiki/Karuta). Every grammar point is a card:

- **Learn** turns over new cards, five at a time, each with real sentences, then a short quiz.
- **Reviews** lay cards on the mat. Grab the one missing from the sentence. Later you type it. Spaced repetition brings each card back shortly before you'd forget it.
- **Read** gives you short stories written with the grammar you just learned. Tap a word to look it up.
- **Cards** holds every grammar point from N5 to N1. Start at any level, and mark what you already know.

You can try the whole app from the front page without an account. It comes in four looks, light and dark.

ibbun is a side project and a working showcase, still under construction. [docs/screens.md](docs/screens.md) lists what each screen does.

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
- [How the video is made](https://github.com/LorexGitHub/ibbun/tree/8804e89b811c6653c2be58d896576a210897238a/assets/showcase/film)

Most of ibbun is built by AI agents, one issue per slice. Agents start with [CLAUDE.md](CLAUDE.md).

## Credits

The grammar and example sentences in the video are from [hanabira.org](https://hanabira.org) (CC BY 4.0), and the word meanings are from [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) by the EDRDG (CC BY-SA 4.0). The app's Credits page lists every source.
