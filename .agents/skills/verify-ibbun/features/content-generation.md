# content-generation

Admin slice with no screens yet. It is the `content.generate`, `batch-text.generate` and `practice.generate` job handlers in `apps/worker`; the journeys below drive it through the queue and read the result from Postgres.

## Sub-features

- **Example Sentences** for a Grammar Point (`kinds/example-sentence/`): Draft Sentence, Example and accepted answer with `generated` Provenance.
- **Japanese Explanations** for a Grammar Point (`kinds/explanation/`): a Draft `japanese_explanation` with `generated` Provenance. A matching ja Wiktionary entry goes into the prompt as reference and into the Provenance `inputs`.
- **Batch Texts** (`kinds/reading-passage/`): `batch-text.generate` opens a Generation Request (`kind = batch-text`, target = a passage id derived from Learner and batch, `reason` carries the batch) and enqueues `content.generate`. The attempt writes a Draft Reading Passage (prose, Sentences linked in order) and the Learner's Batch Text record in `progress.texts`. The prompt carries the earlier items (weakest first), a target length that grows with the level's progress, the rotated passage type, and the cast and episode summary of the last episode at that level.
- **Merge proposals** (`kinds/proposals/merge.ts`, kind `merge_proposal`): target is a hanabira Grammar Point (`source_key.dataset = 'hanabira'`); candidates are the Grammar Points keyed `tanos`. Writes a `merge proposal` queue entry, no record.
- **Batch Texts** (`kinds/reading-passage/`): `batch-text.generate` opens a Generation Request (`kind = batch-text`, target = a passage id derived from Learner and batch, `reason` carries the batch) and enqueues `content.generate`. The attempt writes a Draft Reading Passage (prose, Sentences linked in order) and the Learner's Batch Text record in `progress.texts`. The prompt carries the earlier items (weakest first), a target length that grows with the level's progress, the rotated passage type, and the cast and episode summary of the last episode at that level.
- **Merge proposals** (`kinds/proposals/merge.ts`, kind `merge_proposal`): target is a hanabira Grammar Point (`source_key.dataset = 'hanabira'`); candidates are the Grammar Points keyed `tanos`. Writes a `merge proposal` queue entry, no record.
- **Practice Texts** (`kinds/practice-text/`, request `kind = 'practice-text'`): `practice.generate` `{ learnerId, practiceTextId }` looks up the Practice Text record `reading` or `listening` already wrote in `progress.texts` (its choices: level, form, passage type, length, topic) and opens a request whose target is the record's `passageId`. The attempt writes a Draft Reading Passage: `form = prose` for a passage, or `form = dialogue` with `passage_contains_sentence.speaker` (男/女) on every line and 2 `comprehension_questions`. Dialogue lines and task types per level come from `kinds/practice-text/task-types.ts`. The prompt gives the Learner's weakest Known items of the level (weakest first, about one per 50 characters or one per dialogue line) and asks for at least half. No record for the id, or a request already open for the passage: nothing happens.
- **Grammar Point fields and Matcher Rule** (`kinds/grammar-fields/`, request `kind = 'grammar-fields'`): updates the draft point's `grammar_point` row in place (title, forms, formation, register, meaning, `matcher_rule`; `notes` is left alone) and adds `generated` Provenance. The point stays `draft`. A rule that misses any of the point's own tokenised example Sentences is refused as an invalid answer, so the attempt is spent and the model sees why.
- **A level's missing requests** (`pnpm content:generate --level N5 [--learner <id>] [--points 20] [--texts 10]`, `server/request-level.ts`, entry `generate-cli.ts`; needs `DATABASE_URL` and `JOBS_QUEUE_URL`): opens each request below that has never been opened for its kind and target, enqueues `content.generate` for it, and prints `<kind>: <n> opened` per kind. In order: `grammar-fields` for Draft Grammar Points at the level; `examples` for approved ones with no non-rejected Example; `explanation` for approved ones with no non-rejected Japanese Explanation; with `--learner`, `batch-text` up to `--texts` for that Learner at the level, earlier ones counted, each batch 10 approved Words at the level in id order. `--points N` keeps stages 1–3 to the first N Grammar Points at the level by id (Draft or approved), so every run works on the same small set. A Grammar Point's level here counts Draft level candidates too, since the seed's are Draft. Batch Text requests are opened directly, not through `batch-text.generate`, so a rerun before the worker runs sees them. A rerun opens nothing; rerun after each review round, since stages 2–4 find targets only once points are approved.
- **Generation Runs**: one per LLM call (model, template version, inputs, tokens, cost), including calls that gave no usable answer.
- **Attempts**: 3 per Generation Request, then `generation failed` in the queue.
- **Redelivery**: an attempt claims its request first by moving `open` to `in review` in one conditional update. A second copy running at the same moment finds it claimed and returns without calling the model. A run that throws releases the claim back to `open`.
- **Daily token budget**: the Learner-triggered pool (Batch Texts and Practice Texts) at most 50%, the rest for everything else; a spent pool pauses its work and queues `budget exhausted` naming the pool (`learner` or `general`).

## How to get to it (user POV)

There is no Learner or admin screen. The supervisor sees its effects in the Content Approval queue (`generation failed`, `budget exhausted`) once `content-approval` exists. Until then, check the tables.

## Driving it with Playwright

Nothing to drive in a browser yet. Journey (API and database only):

1. Start the stack (`verify-ibbun` launch). Set `ANTHROPIC_API_KEY`, or run locally without a key (ADR 0016): `LLM_PROVIDER=ollama,claude-code` and `LLM_GENERATOR_MODEL=gemma4:12b` (Ollama with `gemma4:12b` pulled, a logged-in `claude` CLI); or stub the LLM; `DAILY_TOKEN_BUDGET` defaults to 2,000,000.
2. Open a request: insert a `content_graph.generation_request` row with `kind = 'examples'`, `status = 'open'`, `attempts = 0` for an approved Grammar Point, then enqueue `content.generate` with `{ "requestId": "<id>" }`.
3. Expect: a `generation_run` row for the request with tokens and cost; draft `sentence`, `example` and `example_answer` rows whose `provenance.source.kind = 'generated'` and `generationRunId` is that run; the request `in review`; a `content.review` job queued.
4. Budget: set `DAILY_TOKEN_BUDGET=100`, repeat. The second request stays `open` with 0 attempts and one unresolved `queue_entry` with reason `budget exhausted` and `detail.pool = 'general'`.

5. Batch Text: enqueue `batch-text.generate` with `{ learnerId, level: "N5", itemIds: [<approved Word id>] }`. Expect: a `batch-text` request `in review` with one Generation Run; a draft `reading_passage` (id = the request's `target_id`) with draft `sentence` rows linked by `passage_contains_sentence`; one `progress.texts` row (`kind = batch`, `episode = 1`, `detail` holding the cast and summary); a `content.review` job. Enqueue it again: nothing changes. Enqueue a second batch: `episode = 2`, and the prompt (Generation Run `inputs`) has the first episode's summary.
6. Proposals: open a `merge_proposal` request for a draft hanabira Grammar Point (with at least one `tanos` Grammar Point). Expect an unresolved `queue_entry` row with reason `merge proposal`, `generation_run_id` set, `detail` holding the proposed match and a reason, and the request `in review`. `content.review` fails until the proposals rubric (#88) exists.

7. Explanations: insert a request with `kind = 'explanation'` for an approved Grammar Point study item id and enqueue `content.generate`. Expect a draft `japanese_explanation` row (`grammar_point_id` set) with `generated` Provenance. A Word, Word sense or Kanji id uses its 3 attempts and lands in the queue as `generation failed`. For a Grammar Point with a `wiktionary-ja` explanation, the draft's Provenance `inputs` contain that explanation's id and the Generation Run `inputs` contain its text.
5. Grammar fields: for a `draft` Grammar Point with an empty `meaning`, insert a request with `kind = 'grammar-fields'` and enqueue `content.generate`. Expect the `grammar_point` row filled, `matcher_rule` a `{ "pattern": [...] }` object, the study item still `draft`, the request `in review`. With example Sentences that have tokens, the stored rule matches each of them.
9. Level run: after `pnpm content:import`, run `pnpm content:generate --level N5`. Expect `grammar-fields: 176 opened` (the N5 seed) and 0 for the rest, then the same command again prints 0 for every kind. Approve a few N5 Grammar Points (study item and level candidate), rerun with `--learner <Learner id> --texts 2`: expect `examples` and `explanation` for those points, `batch-text: 2`, and `select kind, count(*) from content_graph.generation_request group by kind` matching. No N4 target gets a request.


8. Practice Text: insert a `progress.texts` row (`kind = practice`, level N5, form `passage` or `dialogue`, a fresh `passage_id`, passage type, length), then enqueue `practice.generate` with `{ learnerId, practiceTextId: <its id>, level: "N5", kind }`. Expect a `practice-text` request `in review` with `target_id` = that `passage_id`, a draft `reading_passage` of the right `form` (dialogue: `speaker` on every line, 2 questions) and a `content.review` job. Give the Learner Known N5 items first and the Generation Run `inputs` list them, weakest first. Enqueue it again: nothing changes.

Preconditions: Postgres from Compose with migrations applied; an approved Grammar Point with a level.

## Gotchas


- A retry of a Batch Text rewrites the same passage id: the rejected attempt's links are retired. The Batch Text record is written once, with the first attempt, so its cast and summary come from that attempt.
- Earlier items, and a Practice Text's weakest Known items, are ordered by Mastery, then soonest due; `progress` does not expose stability.
- `practice.generate` does not write the Practice Text record: the enqueuing slice records it first (that is what counts toward the 5-per-24 h limit) and passes its id.
- Practice Texts have no reviewer rubric yet (#91); `content.review` throws for them until it exists.
- A paused request is not retried by the queue. `resumePaused()` re-enqueues open requests whose pool has budget again; nothing calls it on a schedule yet.
- Grammar fields have no reviewer rubric yet (`content-approval` has none for `grammar-fields`); `content.review` will throw for these requests until that slice adds one.
- Drafts have no tokens until `content-approval` runs Sudachi, and the generator's whole-Sentence reading is not stored, so reading check 2 compares only the target's reading (kept as the accepted answer).
- The budget counts Generation Runs, so reviewer calls count only once `content-approval` records them as runs.

8. VOICEVOX Lambda image (#253): `docker build -t mojibun-voicevox-lambda docker/voicevox`, download `aws-lambda-rie` (x86_64), then `node scripts/measure-voicevox-lambda.mjs <path to aws-lambda-rie>`. Expect one row per memory size (2, 3 and 4 GB) with a cold start under 10 s and clips of a few seconds; at 3 GB about 3 s for a 3 s sentence. Signed calls: `pnpm vitest run platform/tts` (signatures pinned to the AWS SDK's signer).
