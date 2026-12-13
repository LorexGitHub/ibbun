# content-graph fixture

The hand-made N5 fixture graph (#58): 10 Grammar Points and 10 Words, ibbun-owned (licence `ibbun`, Provenance `fixture`). It holds Grammar Points, Sentences and Words only (ADR 0019). Each Grammar Point has two approved Examples; each Word is dictionary data with two Sentences that use it, and no Examples. Learners meet it through every reading slice in dev; it has no screen of its own.

## Sub-features

- `loadN5Fixture` loads it through `content-graph/authoring`; a second load does nothing.
- It refuses to load when `NODE_ENV=production`.
- `n5Fixture()` from `@ibbun/content-graph/testing` gives the same rows to the in-memory fake.
- Grammar Point is the only Study Item type. Words live in `content_graph.word` under their own key; Kanji are facts in `content_graph.kanji` (character, jōyō grade, JLPT Level), and the fixture has none.

## How to get to it (user POV)

Not user-facing. Load it into the dev database, then open any slice that reads the Content Graph (browse, learn).

## Driving it with Playwright

Preconditions: the stack is up (`verify.sh up`) and migrations have run.

- Load: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture` prints `N5 fixture: 10 Grammar Points and 10 Words loaded`; run again, it prints `already loaded`.
- Stored values, for Provenance `00000058-0000-7000-8000-000000000000`:
  - `select type, count(*) from content_graph.study_item where provenance_id = '…' group by type` shows 10 `grammar_point` and nothing else.
  - `select count(*) from content_graph.word where provenance_id = '…'` shows 10.
  - `select count(*) from content_graph.kanji` shows 0 on a database with only the fixture.
- Refusal: `NODE_ENV=production DATABASE_URL=… pnpm --filter @ibbun/content-graph seed:fixture` exits non-zero with "refused in production" and the counts above are unchanged.

## Gotchas

- Fixture ids are fixed (`00000058-…`), so the load is idempotent by its Provenance row, not by content. The first id after the Provenance is a Word's.
- Sentences carry no Sudachi tokens, so Dictation cannot be graded against fixture Sentences.
- `content_graph.word_contains_kanji`, `clip_voices_sentence` and `listening_clip` no longer exist.
- The content-graph interfaces reject malformed input with a `TypeError` starting `invalid`: a blank `search` query, a non-uuid id, an unknown key. The fixture load is unaffected.
