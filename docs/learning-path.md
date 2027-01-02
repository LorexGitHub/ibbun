# Learning Path

Decided in [#15](https://github.com/LorexGitHub/ibbun/issues/15), with the level and order rules set in [#12](https://github.com/LorexGitHub/ibbun/issues/12). Terms follow [CONTEXT.md](../CONTEXT.md). Why the path is code with a per-Learner seed and no stored order is in [ADR 0009](adr/0009-learning-path-as-versioned-strategy.md).

The Learning Path decides which New Grammar Points Learn offers next, and which are locked. The Content Graph holds no order ([content-graph.md](content-graph.md)), so every rule here is computed from fact links and the Learner's own history.

## Active Levels

Grammar Points are the only Study Item ([ADR 0019](adr/0019-grammar-points-are-the-only-study-item.md)), so the path is per JLPT Level. A Learner picks any set of **Active Levels**: N5 to N1, or Unlevelled. For example: N4 and N3. Progress in a level is kept when it is made inactive and active again. A Learner with no Active Level gets N5.

- **Strict order within a level.** Learn offers a Grammar Point only once every Grammar Point before it in its level has been introduced. Points only need to be introduced, not mastered.
- **Free choice between levels.** No level gates another. A Learner can study N1 before N5.
- **Unlevelled** Grammar Points are never offered unless the Learner makes Unlevelled an Active Level.

A Learn batch takes Grammar Points from the Active Levels in rounds:

- Each round goes through the Active Levels in order, easiest first, and each level contributes its next unlocked Grammar Point.
- A level with no unlocked Grammar Point left drops out of the rotation.

Batch size belongs to the `learn` slice and the Learner's preferences, not to the Learning Path. A Learner takes as many batches as they like, unless they chose a number of new cards a day ([accounts.md](accounts.md#daily-limits)).

### Introduced

A Grammar Point counts as introduced once it has passed Learn, been made Known by Placement, or been skipped in Learn with "I know this". These are all read from `progress`.

### Grammar Points that never block

- **Suspended** Grammar Points (no approved Example) and **Retired** ones are skipped. A Suspended point that later becomes studyable is offered next, because it sits earlier in the order.
- A Grammar Point whose JLPT Level changes moves to its new level. If it was already introduced, nothing happens.

## Order within a level

Grammar Points are sorted by how many other Grammar Points of the same level their approved Examples demonstrate, fewest first, then by a per-Learner random tie-break.

The tie-break is `hash(learner seed, Study Item ID)`. Two Learners starting the same level see different first points among equals. Adding a new point never reshuffles the others.

The sort key comes from fact links (Sentence demonstrates Grammar Point), so the graph stays free of order. Grammar Points whose Examples need little other grammar come first. There are no dependencies: nothing is pulled into a batch.

## Learn now

A Learner can start any Grammar Point early on purpose: a locked one, one from a level that isn't active, or an Unlevelled one. The Learning Path guides; it never stops a Learner from learning what they want.

- Library shows a **Locked** badge and a **Learn now** button. It shows no position number, because each Learner's order is different.
- A Grammar Point tapped in a text offers Learn now too, when the Learner hasn't met it ([batch-text.md](batch-text.md#reading-screen)).
- Learn now runs the normal Learn flow (lesson, then the quiz that must be fully correct).
- The point counts as introduced. When its level's order reaches it, it is skipped.

Locked Grammar Points can always be read in Library and practised in Cram.

## Batch Texts

A Batch Text comes after every N Learn batches ([batch-text.md](batch-text.md#when-a-batch-text-comes)). A text can mix levels; its level is the hardest level among its Grammar Points, with Unlevelled counting as the hardest. A Learn now batch counts toward N like any other.

## Storage and swapping

- The Learning Path is **code**: a named, versioned strategy in core `learning-path`. There is no rule language.
- **No order is stored.** Each Learner has one random seed in the `learning_path` schema, set at sign-up, and their Active Levels. The order is recomputed from the Content Graph and the seed. Introduced items are read from `progress`.
- **Swapping** means deploying a new strategy version and pointing one config value at it. Already-introduced items don't change; only the order of what is left does. There is no migration and no per-Learner choice of strategy.

### Interface

`learning-path` exposes:

- `next(learner, n)`: the next `n` Grammar Points for a Learn batch, drawn from the Active Levels as above.
- `forItem(learner, item)`: the Grammar Point, for Learn now.
- `isLocked(learner, item)`: for the Library badge.
- reads and writes of the Learner's Active Levels.

It reads `content-graph` (approved, non-retired Grammar Points, levels, links) and `progress` (introduced items), as the [core dependency rules](architecture.md#core-modules) allow.
