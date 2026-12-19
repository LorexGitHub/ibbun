# Build plan

Decided in [#40](https://github.com/LorexGitHub/ibbun/issues/40). Terms follow [CONTEXT.md](../CONTEXT.md). The slices, core modules and dependency rules are in [architecture.md](architecture.md).

This plan cuts the rebuild into issues that AI-agent engineers can each pick up on their own without colliding. The issues themselves are data in [`scripts/build-plan/issues.py`](../scripts/build-plan/issues.py). The table below is generated from it, so change the data and rerun the script; don't edit the table.

## How the work is cut

- **Wave 0 builds the whole core** before any slice: every interface the specs name, with its fake and contract tests. That keeps a dozen slice agents from adding to `content-graph` at the same time. `content-graph` is split into parallel issues that each own a subfolder: schema and reads, authoring, `applySnapshot()`, levels, `grade()`, the automatic checks, licences and Attribution, and job contracts.
- **The skeleton comes before the gates, and both come before any core code.** No core PR merges without dependency-cruiser, crapper, dryer and mutator in CI.
- **A hand-made N5 fixture graph** lets Learner slices and their Playwright specs start without waiting for the importers and Content Approval. It is ibbun-owned with Provenance `fixture`, and loads in dev and test only.
- **Big slices get a base issue, then follow-ups in their own subfolders** (`slices/import/sources/<source>/`, `slices/content-generation/kinds/<kind>/`, `slices/content-approval/rubrics/<kind>/`, and so on). The follow-ups run in parallel and never touch each other's files.
- **A generated kind is two issues:** its generator in `content-generation` and its rubric in `content-approval`, so each issue changes one slice folder.
- **Generated seeds wait for Content Approval.** The Grammar Point seed and the ja Wiktionary seed are blocked by `approval-base` and the proposals generator. Plain importers depend only on `import-base`.
- **Each issue states short acceptance criteria and links the spec section.** The docs stay authoritative. Every issue also requires the CI gates, its `verify-ibbun` feature file, and evidence from a separate verifier agent.

## Milestones

| Milestone | Delivers |
|---|---|
| **M1: first playable** | Wave 0, the fixture, `account`, `learn` and `reviews` bases, `dashboard`, `browse`. A Learner can sign up, learn an N5 batch and review it |
| **M2: real content** | Every importer and seed, `content-approval`, `content-generation` with the kinds real content needs to be approvable (Examples, answer data, Japanese Explanations, Grammar Point fields, proposals) |
| **M3: everything else** | Batch Texts, listening, Practice Texts, Wrap-Up and Ghosts, Learn now, flags, `cram`, `placement`, `credits` |

M2 includes Japanese Explanations, Grammar Point fields and proposals because an Example can't be approved without a Japanese Explanation ([review-answer-model.md](review-answer-model.md#approval-rule)), and the Grammar Point and Wiktionary seeds can't run without proposals.

## Labels and blocking

- Type: `wave-0`, `slice` or `seed`.
- Blocking uses GitHub's native **blocked by** dependencies. Each body also lists `Blocked by #n`.
- `ready-for-agent` goes only on issues with no open blocker; the rest carry `blocked`. The [`unblock` workflow](../.github/workflows/unblock.yml) swaps the labels when an issue's last blocker closes. Agents pick only `ready-for-agent` issues.
- Every issue follows [the slice issue template](../.github/ISSUE_TEMPLATE/slice.md).

## Changing the plan

Edit `scripts/build-plan/issues.py`, then:

```sh
python3 scripts/build-plan/plan.py check   # keys, blockers, cycles, milestones, spec links
python3 scripts/build-plan/plan.py render  # regenerate the table below
python3 scripts/build-plan/plan.py file    # create or update issues; idempotent by title
```

`filed.json` maps plan keys to issue numbers.

## Issues

<!-- BEGIN GENERATED -->

### M1: first playable (23 issues)

| Issue | Type | Layer | Folder | Blocked by |
|---|---|---|---|---|
| #45 Wave 0: monorepo, db, jobs, app shells and Compose | `wave-0` | 0 | `apps/*, platform/db, platform/jobs, root config` | none |
| #46 Wave 0: CI gates | `wave-0` | 1 | `.github/workflows, root config` | #45 |
| #47 Wave 0: content-graph schema, reads, fake and contract tests | `wave-0` | 2 | `core/content-graph` | #45, #46 |
| #48 Wave 0: learner accounts, sessions and roles; platform auth and mail | `wave-0` | 2 | `core/learner, platform/auth, platform/mail` | #45, #46 |
| #49 Wave 0: nlp, tts and llm adapters with fakes | `wave-0` | 2 | `platform/nlp, platform/tts, platform/llm` | #45, #46 |
| #50 Wave 0: Hum UI kit from the mock | `wave-0` | 2 | `platform/ui` | #45, #46 |
| #51 Wave 0: content-graph/authoring writes, Approval Decisions and Generation Requests | `wave-0` | 3 | `core/content-graph (authoring entry point)` | #47 |
| #52 Wave 0: the pure grade() function | `wave-0` | 3 | `core/content-graph (grade)` | #47 |
| #53 Wave 0: automatic content checks | `wave-0` | 3 | `core/content-graph (authoring/checks)` | #47 |
| #54 Wave 0: licences and Attribution | `wave-0` | 3 | `core/content-graph (licensing)` | #47 |
| #55 Wave 0: shared job contracts | `wave-0` | 3 | `core/content-graph (jobs)` | #47 |
| #56 Wave 0: progress Review log, Scheduler, Mastery and Known | `wave-0` | 3 | `core/progress` | #47 |
| #57 Wave 0: verify-ibbun skill | `wave-0` | 3 | `.agents/skills/verify-ibbun` | #45, #50 |
| #58 Wave 0: hand-made N5 fixture graph for dev and test | `wave-0` | 4 | `core/content-graph (fixtures)` | #51 |
| #59 Wave 0: applySnapshot() and the refresh rules | `wave-0` | 4 | `core/content-graph (authoring/snapshot)` | #51 |
| #60 Wave 0: Level Candidates, derived levels and computed levels | `wave-0` | 4 | `core/content-graph (levels)` | #51 |
| #61 Wave 0: Batch Text and Practice Text records, Cleared Level, furigana rule | `wave-0` | 4 | `core/progress (texts)` | #56 |
| #62 Wave 0: learning-path strategy, Tracks and seed | `wave-0` | 4 | `core/learning-path` | #47, #56 |
| #63 Slice: account | `slice` | 4 | `slices/account` | #50, #57, #48 |
| #70 Slice: learn (batch, lesson, quiz) | `slice` | 5 | `slices/learn` | #50, #57, #48, #62, #56, #52, #58 |
| #71 Slice: reviews (session) | `slice` | 5 | `slices/reviews` | #50, #57, #48, #56, #52, #58 |
| #72 Slice: dashboard | `slice` | 5 | `slices/dashboard` | #50, #57, #48, #56, #58 |
| #73 Slice: browse | `slice` | 5 | `slices/browse` | #50, #57, #48, #47, #62, #58 |

### M2: real content (23 issues)

| Issue | Type | Layer | Folder | Blocked by |
|---|---|---|---|---|
| #64 Slice: content-approval (checks, reviewer agent, queue) | `slice` | 4 | `slices/content-approval` | #50, #57, #48, #51, #53, #55, #49 |
| #65 Slice: content-generation (requests, runs, budget) and Example Sentences | `slice` | 4 | `slices/content-generation` | #50, #57, #48, #51, #55, #54, #49 |
| #74 Seed: import framework and JMdict | `seed` | 5 | `slices/import` | #50, #57, #48, #59, #60 |
| #75 Slice: content-approval spot-check sampling | `slice` | 5 | `slices/content-approval/sampling` | #64 |
| #76 Slice: content-generation kind: answer data | `slice` | 5 | `slices/content-generation/kinds/answer-data` | #65 |
| #77 Slice: content-generation kind: Japanese Explanations | `slice` | 5 | `slices/content-generation/kinds/explanation` | #65 |
| #78 Slice: content-generation kind: Grammar Point fields and Matcher Rules | `slice` | 5 | `slices/content-generation/kinds/grammar-fields` | #65 |
| #79 Slice: content-generation kind: merge and sense-alignment proposals | `slice` | 5 | `slices/content-generation/kinds/proposals` | #65 |
| #85 Slice: content-approval rubric: Examples and answer data | `slice` | 5 | `slices/content-approval/rubrics/example` | #64 |
| #86 Slice: content-approval rubric: Japanese Explanations | `slice` | 5 | `slices/content-approval/rubrics/explanation` | #64 |
| #87 Slice: content-approval rubric: Grammar Point fields and Matcher Rules | `slice` | 5 | `slices/content-approval/rubrics/grammar-fields` | #64 |
| #88 Slice: content-approval rubric: merge and alignment proposals | `slice` | 5 | `slices/content-approval/rubrics/proposals` | #64 |
| #89 Slice: content-approval rubric: refresh flags | `slice` | 5 | `slices/content-approval/rubrics/refresh` | #64 |
| #96 Seed: KANJIDIC2 and KRADFILE | `seed` | 6 | `slices/import/sources/kanjidic2` | #74 |
| #97 Seed: KanjiVG | `seed` | 6 | `slices/import/sources/kanjivg` | #74 |
| #98 Seed: Tatoeba Sentences | `seed` | 6 | `slices/import/sources/tatoeba` | #74, #49 |
| #99 Seed: Word JLPT Levels from yomitan-jlpt-vocab | `seed` | 6 | `slices/import/sources/yomitan-jlpt-vocab` | #74 |
| #100 Seed: Kanji JLPT Levels from Tanos | `seed` | 6 | `slices/import/sources/tanos-kanji` | #74 |
| #101 Seed: derived-link rebuilds | `seed` | 6 | `slices/import/sources/derived-links` | #74, #49 |
| #102 Seed: pitch accent from UniDic | `seed` | 6 | `slices/import/sources/unidic-pitch` | #74 |
| #103 Seed: Grammar Points from hanabira and Tanos | `seed` | 6 | `slices/import/sources/grammar-seed` | #74, #64, #79 |
| #104 Seed: Japanese Explanations from ja Wiktionary | `seed` | 6 | `slices/import/sources/ja-wiktionary` | #74, #64, #79 |
| #112 Seed: Matcher Rule runs | `seed` | 7 | `slices/import/sources/matcher-runs` | #74, #103 |

### M3: everything else (22 issues)

| Issue | Type | Layer | Folder | Blocked by |
|---|---|---|---|---|
| #66 Slice: listening free practice | `slice` | 4 | `slices/listening` | #50, #57, #48, #56, #52 |
| #67 Slice: cram | `slice` | 4 | `slices/cram` | #50, #57, #48, #56, #52 |
| #68 Slice: placement | `slice` | 4 | `slices/placement` | #50, #57, #48, #56, #47 |
| #69 Slice: credits | `slice` | 4 | `slices/credits` | #50, #57, #54 |
| #80 Slice: content-generation kind: Reading Passages and Batch Texts | `slice` | 5 | `slices/content-generation/kinds/reading-passage` | #65, #61 |
| #81 Slice: content-generation kind: Practice Texts | `slice` | 5 | `slices/content-generation/kinds/practice-text` | #65, #61 |
| #82 Slice: content-generation kind: listening dialogues | `slice` | 5 | `slices/content-generation/kinds/dialogue` | #65 |
| #83 Slice: content-generation kind: single-Sentence clip selection | `slice` | 5 | `slices/content-generation/kinds/clip-selection` | #65 |
| #84 Slice: content-generation kind: audio synthesis | `slice` | 5 | `slices/content-generation/kinds/synthesise` | #65 |
| #90 Slice: content-approval rubric: Reading Passages and Batch Texts | `slice` | 5 | `slices/content-approval/rubrics/reading-passage` | #64 |
| #91 Slice: content-approval rubric: Practice Texts | `slice` | 5 | `slices/content-approval/rubrics/practice-text` | #64 |
| #92 Slice: content-approval rubric: dialogues | `slice` | 5 | `slices/content-approval/rubrics/dialogue` | #64 |
| #93 Slice: content-approval rubric: Learner answer flags | `slice` | 5 | `slices/content-approval/rubrics/flags` | #64 |
| #94 Slice: reading (Reading Passages and Batch Text episodes) | `slice` | 5 | `slices/reading` | #50, #57, #48, #61 |
| #95 Slice: listening Practice Text dialogues | `slice` | 5 | `slices/listening/practice` | #66, #61, #55 |
| #105 Slice: learn Listening Clip lesson | `slice` | 6 | `slices/learn/listening` | #70 |
| #106 Slice: learn Batch Text hand-off | `slice` | 6 | `slices/learn/batch-text` | #70, #61, #55 |
| #107 Slice: learn now | `slice` | 6 | `slices/learn/learn-now` | #70 |
| #108 Slice: reviews Wrap-Up and Ghosts | `slice` | 6 | `slices/reviews/wrap-up` | #71 |
| #109 Slice: reviews Listening Clips | `slice` | 6 | `slices/reviews/listening` | #71 |
| #110 Slice: reviews 'my answer was right' flags | `slice` | 6 | `slices/reviews/flags` | #71 |
| #111 Slice: reading Practice Texts | `slice` | 6 | `slices/reading/practice` | #94, #55 |

### M4: grammar and texts pivot (30 issues)

| Issue | Type | Layer | Folder | Blocked by |
|---|---|---|---|---|
| #342 Pivot: content-graph reads Words as dictionary data and Kanji as facts | `wave-0` | 0 | `core/content-graph` | #341 |
| #343 Pivot: the Tide sea engine and zoned screen shell | `wave-0` | 0 | `platform/ui` | #341 |
| #344 Pivot: remove the listening slice | `slice` | 0 | `slices/listening` | #341 |
| #345 Pivot: docs and glossary consistency pass | `docs` | 0 | `docs, CONTEXT.md` | #341 |
| #346 Pivot: a Grammar Point is studyable with an approved Example and Japanese Explanation | `wave-0` | 1 | `core/content-graph (authoring)` | #342, #341 |
| #347 Pivot: texts bounded by Word level, and Mixed furigana by Word level | `wave-0` | 1 | `core/content-graph (authoring/checks)` | #342, #341 |
| #348 Pivot: Active Levels replace Tracks in the Learning Path | `wave-0` | 1 | `core/learning-path` | #342, #341 |
| #349 Pivot: Tide's bottom band for short windows and phones | `wave-0` | 1 | `platform/ui (band layout)` | #343, #341 |
| #350 Pivot: Cram of Grammar Points in Tide | `slice` | 1 | `slices/cram` | #342, #343, #341 |
| #351 Pivot: remove the Kanji, Word-study and listening import sources | `slice` | 1 | `slices/import` | #342, #341 |
| #352 Pivot: remove Kanji, Word and listening generation kinds | `slice` | 1 | `slices/content-generation` | #342, #341 |
| #353 Pivot: content approval for grammar and texts only, and Tanos merges | `slice` | 1 | `slices/content-approval` | #342, #341 |
| #354 Pivot: progress for Grammar Points only, Lookups, Unread texts and Cleared Level | `wave-0` | 2 | `core/progress` | #342, #347, #341 |
| #355 Pivot: Settings, Welcome and Log in in Tide with grammar copy | `slice` | 2 | `slices/account` | #343, #348, #341 |
| #356 Pivot: audit N5 and N4 Word levels that fail texts | `slice` | 2 | `slices/import/sources/editorial-levels` | #347, #341 |
| #357 Pivot: grammar content made studyable level by level | `slice` | 2 | `slices/content-generation (grammar order)` | #352, #346, #341 |
| #358 Pivot: Learn teaches Grammar Points only, and every batch ends in its Batch Text | `slice` | 3 | `slices/learn` | #342, #354, #348, #341 |
| #359 Pivot: Reviews of Grammar Points only | `slice` | 3 | `slices/reviews` | #342, #354, #341 |
| #360 Pivot: Reading with Unread Batch Texts, tappable grammar and Lookups | `slice` | 3 | `slices/reading` | #347, #354, #341 |
| #361 Pivot: Today and the Level page for Grammar Points and Unread texts | `slice` | 3 | `slices/dashboard` | #354, #348, #341 |
| #362 Pivot: Placement as a Grammar Point ledger in Tide | `slice` | 3 | `slices/placement` | #342, #354, #343, #341 |
| #363 Pivot: Library of Grammar Points in Tide | `slice` | 3 | `slices/browse` | #342, #354, #343, #341 |
| #409 Pivot: Grammar Point is the only Study Item type in content-graph | `wave-0` | 4 | `core/content-graph` | #342, #347, #354, #348, #344, #358, #359, #360, #361, #362, #363, #350, #351, #352, #353, #341 |
| #364 Pivot: remove VOICEVOX and Sentence Audio | `wave-0` | 4 | `platform/tts, compose.yaml` | #344, #352, #358, #359, #360, #341 |
| #365 Pivot: Reviews in Tide | `slice` | 4 | `slices/reviews (web)` | #359, #343, #341 |
| #366 Pivot: Learn in Tide | `slice` | 4 | `slices/learn (web)` | #358, #343, #341 |
| #367 Pivot: Reading in Tide at low tide | `slice` | 4 | `slices/reading (web)` | #360, #343, #341 |
| #368 Pivot: Today and the Level page in Tide | `slice` | 4 | `slices/dashboard (web)` | #361, #343, #341 |
| #369 Pivot: drop VOICEVOX from the AWS stack and cost model | `wave-0` | 5 | `infra, scripts/cost-model.mjs` | #364, #341 |
| #370 Pivot: credits without KanjiVG, UniDic pitch, ja Wiktionary and VOICEVOX | `slice` | 5 | `slices/credits` | #351, #364, #341 |

### M5: Batch Text generation (13 issues)

| Issue | Type | Layer | Folder | Blocked by |
|---|---|---|---|---|
| #493 Docs: ADR 0026, Confidence and the Batch Text glossary | `docs` | 0 | `docs, CONTEXT.md` | none |
| #502 Docs: Batch Text every N Learn batches, split into texts of 4–5 Grammar Points | `docs` | 0 | `docs, CONTEXT.md` | none |
| #494 Platform: llm provider for Bedrock Mantle (SigV4, Flex tier, token logging) | `wave-0` | 0 | `platform/llm` | none |
| #495 Core: progress Confidence on Batch Texts and Comprehension Marks | `wave-0` | 1 | `core/progress (texts)` | #493 |
| #496 Core: Batch Text checks with Blind Spots as data | `wave-0` | 1 | `core/content-graph (authoring/checks)` | #493 |
| #497 Slice: content-generation Batch Text prompt builder, Genre and Setting pools | `slice` | 1 | `slices/content-generation/kinds/batch-text/prompt` | #493 |
| #503 Slice: learn triggers a Batch Text every N batches, with the points split into texts | `slice` | 1 | `slices/learn` | #502, #493 |
| #504 Slice: account preference for how often a Batch Text comes (every 3 or 5 batches) | `slice` | 1 | `slices/account` | #502 |
| #498 Slice: content-generation Batch Text writer with Kimi K2.5 and feedback retries | `slice` | 2 | `slices/content-generation/kinds/batch-text` | #494, #495, #497 |
| #499 Slice: content-approval Batch Text checks, DeepSeek review and Confidence | `slice` | 2 | `slices/content-approval/rubrics/batch-text` | #494, #495, #496 |
| #500 Slice: reading Confidence mark, Comprehension Marks and kanji hover | `slice` | 2 | `slices/reading` | #493, #495 |
| #505 Data: Batch Text prompt pools for every Grammar Point (form, situation, tags, examples) | `seed` | 2 | `data (Grammar Point pools)` | #494, #497 |
| #501 Slice: content-approval Confidence and token cost row | `slice` | 3 | `slices/content-approval/confidence` | #495, #499 |

111 issues in 8 layers. An issue's layer is one more than its deepest blocker's; everything in one layer can run in parallel once the layer before it is closed.

<!-- END GENERATED -->
