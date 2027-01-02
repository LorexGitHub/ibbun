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

## Stories

One example for each level, in the app's reader. The highlighted parts are the grammar cards the story is written with. The English is only here: the app shows no translation. These five were written for this page.

### N5: 最後のメロンパン

<img src="assets/stories/n5.webp" width="100%" alt="The N5 story 最後のメロンパン open in the app's reader, with its four grammar points highlighted">

**The Last Melon Bread**

> It is a rainy day. Hana goes to a small bakery. There is only one melon bread left.
>
> "That one, please," says Hana, and the man beside her says it at the same time.
>
> "Go ahead." "No, you go ahead." Neither knows what to do.
>
> Then the baker cuts the bread in half. "Why not eat it together? There's coffee, too."
>
> The rain has stopped, but the two are still talking.

<details>
<summary><b>N4: ねこの名前</b> · The Cat's Name</summary>

<img src="assets/stories/n4.webp" width="100%" alt="The N4 story ねこの名前 open in the app's reader, with its four grammar points highlighted">

**The Cat's Name**

> A white cat has started coming to Ken's house every morning. He has named her Yuki (Snow), and gives her breakfast.
>
> One day, there is a small letter tied around her neck. "Could you tell me where our Mochi goes every morning?"
>
> Ken writes a reply. "She has breakfast at my house."
>
> The next day, another letter comes. "She has breakfast here, too. So that's why she got fat."

</details>

<details>
<summary><b>N3: 十年前の手紙</b> · A Letter from Ten Years Ago</summary>

<img src="assets/stories/n3.webp" width="100%" alt="The N3 story 十年前の手紙 open in the app's reader, with its four grammar points highlighted">

**A Letter from Ten Years Ago**

> In the middle of packing to move, Mari finds an old letter. It says, "To me, ten years from now."
>
> "Are you an astronaut yet? Do you have a dog? Can you eat green peppers?"
>
> Instead of an astronaut, Mari became a bank clerk. She has no dog, either.
>
> That evening, she fries some green peppers and tries them. They are surprisingly good.
>
> Mari decides to write back. "I've managed one of them."

</details>

<details>
<summary><b>N2: 本の間のメモ</b> · The Note in the Book</summary>

<img src="assets/stories/n2.webp" width="100%" alt="The N2 story 本の間のメモ open in the app's reader, with its four grammar points highlighted">

**The Note in the Book**

> There is a small note inside the novel Nao borrowed from the library. "Better not read past this point at night."
>
> Dying to know why, Nao finishes it that very evening. Far from being scary, the story makes the tears flow and flow.
>
> When returning the book, Nao slips in another note. "Better not read it on the train, either."
>
> A month later, Nao is at the library again and opens the book. Now there are five notes.
>
> "The dentist's waiting room was a mistake, too."

</details>

<details>
<summary><b>N1: 赤い手袋</b> · The Red Glove</summary>

<img src="assets/stories/n1.webp" width="100%" alt="The N1 story 赤い手袋 open in the app's reader, with its four grammar points highlighted">

**The Red Glove**

> A single red glove hangs on the park fence, as if waiting for its owner.
>
> On a snowy day, someone builds a snowman beside it and puts the glove on its hand, as if to say, "Here, use this."
>
> From then on, passers-by add a hat, then a scarf, until the snowman is the best dressed in town.
>
> One day, a boy glances at the snowman and stops. "Hey, that's my glove."
>
> He reaches out, then changes his mind. "You can borrow it until spring. Don't lose it."

</details>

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
