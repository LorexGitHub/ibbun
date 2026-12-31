# ADR 0031: Batch Text stories are built from parts the app picks

- Status: Accepted
- Date: 2026-12-31
- Changes: [ADR 0026](0026-batch-text-generation-on-bedrock-mantle.md) (the prompt recipe's "Story", "Plot" and "Genre and setting" points)

## Context

Batch Texts feel alike: the prompt has 8 Settings and one plot (want, problem, solution). Issue [#608](https://github.com/LorexGitHub/ibbun/issues/608) starts the change.

## Decision

- The app picks the **World** (everyday or a fiction type), the **Place**, the **Plot Shape**, and some of Mood, Object and Ending. The AI decides time, weather, relationships and what goes wrong.
- About half of the texts are everyday and half fiction. Never more than 2 of the same kind come in a row.
- Every text gets a World, a Place and a Plot Shape, plus extras: one at a target under 250 characters, two from 250, three from 450.
- Each World has a lowest JLPT Level. A Learner gets that level and everything easier. Unlevelled counts as N1.
- A text has at most 5 difficult Words: the World's theme words, plus at most 3 other Words one or two levels above the text. Theme words are nouns.
- N5 has two characters and one day. Other levels have one to three characters and any time span.
- Japan may appear but is not pushed. Names need not be Japanese.
- Stories are original: no existing characters, series or titles.
- Never violence, death, politics or anything sexual. Mild illness, light romance, shrines and temples are allowed. Alcohol only in passing, from N3.
- Learners do not choose themes.

The picked parts are saved as `story` on the Batch Text record in core `progress`, so a rewrite keeps the same story and other slices can read it without importing content-generation.

The parts are data in `slices/content-generation/kinds/batch-text/prompt/parts/`, one file per fiction World.

## Consequences

- Until issue #612 connects the parts, Batch Texts are still written from ADR 0026's recipe.
- Old records have no `story` and stay valid. `detail` is JSON, so no migration is needed.
- The theme words' readings were checked by hand against JMdict (`jmdict-simplified` 3.6.2, 2026-11-23), because CI holds no dictionary data. A new World needs the same check.
- The Lambda build copies the `worlds/` folder beside the bundle.
