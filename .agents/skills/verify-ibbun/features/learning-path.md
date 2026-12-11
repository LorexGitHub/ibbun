# learning-path (core)

The core module that decides which Grammar Points Learn offers next and which are Locked in Browse ([docs/learning-path.md](../../../../docs/learning-path.md)). It has no screen of its own. A Learner sees it through the `learn` slice (the batch it offers) and the `browse` slice (the Locked badge and Learn now). It stores only a random seed and the Active Levels for each Learner, in `learning_path.learner_path`. No order is stored.

## Sub-features

- Active Levels: N5 to N1 and Unlevelled. New Learners start with N5. A Learner with none saved gets N5 from the migration; a saved `N5:grammar_point` key became `N5`, other Track keys were dropped.
- Input is strict: a repeated or unknown Active Level, a batch size outside 1 to 100 or not a whole number, a non-UUID id, a blank or oversized seed and a stored row that fails the schema are errors, not repaired.
- `next(learner, n)`: rounds over the Active Levels, easiest first, one Grammar Point each. No dependencies are pulled into a batch.
- `forItem(learner, item)` for Learn now; `isLocked(learner, item)` for Browse.
- The strategy is picked by `LEARNING_PATH_STRATEGY` (default `grammar-v2`). `frequency-v1` is gone and is refused.

## How to get to it (user POV)

Through Learn and Browse once those slices are built. Until then, it can only be checked through its tests and its table.

## Driving it with Playwright

Preconditions: baseline stack, and a Learner signed up through the account slice.

- **Seed stored once:** run `docker compose -p ibbun-verify exec postgres psql -U ibbun -c 'SELECT learner_id, seed, active_levels FROM learning_path.learner_path'` after the Learner's first Learn screen. Expect one row with `{N5}`; a reload adds no second row and keeps the seed.
- **Learn batch order:** *Not built yet* (needs the `learn` slice).
- **Locked badge and Learn now:** *Not built yet* (needs the `browse` slice).

## Gotchas

- Two Learners see different first Grammar Points from the same demand tier; that is the seed tie-break, not a bug.
- Suspended Grammar Points (no approved Example, or no approved Japanese Explanation) are never offered and never block a level.
- Kanji, Words and Listening Clips are not on the path: `forItem` returns nothing and `isLocked` is true for them.
