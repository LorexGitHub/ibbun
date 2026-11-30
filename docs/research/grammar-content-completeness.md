# How complete N5–N1 Grammar Point content is today

Researched for [#321](https://github.com/LorexGitHub/ibbun/issues/321), part of map [#319](https://github.com/LorexGitHub/ibbun/issues/319). Dated 2026-11-30, `origin/main` at 8196a63. Terms follow [CONTEXT.md](../../CONTEXT.md).

## Finding

Grammar content blocks the pivot. Every level has its Grammar Points, but almost none are usable:

- The seed creates **1,115 Grammar Points** (N5 176 · N4 174 · N3 195 · N2 254 · N1 316). All arrive `draft`, with no Example, no Japanese Explanation and no Matcher Rule.
- The last real-data report (#191, 2026-11-22) has **7 approved** Grammar Points: 5 at N5 and 2 at N4. None of them has an approved Example, so **all 1,115 are Suspended**. N3–N1 have not been started.
- The only content that a Learner can study today is the **N5 fixture**: 10 approved Grammar Points, each with 2 approved Examples and a Japanese Explanation, and none with a Matcher Rule. The fixture can't share a database with the real content.

**The local database was not reachable**, so this note can't confirm the #191 numbers. Docker Desktop is not running, so the Compose Postgres (`.env`: port 5433, user `mojibun`) is down. The service listening on 5432 is a native PostgreSQL 18 install with neither an `ibbun` nor a `mojibun` role, so it is not ibbun's database. The seed-derived numbers below come from the code plus a count of the upstream files. The approval numbers come from #191 and are flagged as such.

## Per JLPT Level

| | N5 | N4 | N3 | N2 | N1 | Total |
|---|---|---|---|---|---|---|
| Grammar Points after the seed: hanabira + Tanos ¹ | 136 + 40 = **176** | 124 + 50 = **174** | 132 + 63 = **195** | 191 + 63 = **254** | 245 + 71 = **316** | **1,115** |
| hanabira example Sentences (draft, with draft demonstrates links) ¹ | 544 | 494 | 528 | 764 | 980 | 3,310 |
| Approved ² | 5 | 2 | 0 | 0 | 0 | 7 |
| With ≥ 1 approved Example ² ³ | 0 | 0 | 0 | 0 | 0 | 0 |
| With a Japanese Explanation ² ⁴ | 0 | 0 | 0 | 0 | 0 | 0 |
| With a Matcher Rule (draft or approved) ² ⁵ | ≤ 50 | ≤ 50 | 0 | 0 | 0 | ≤ 100 |
| Suspended ³ | 176 | 174 | 195 | 254 | 316 | 1,115 |
| grammar-fields requests failed after 3 attempts ² | 1 | 11 | – | – | – | 12 |
| **N5 fixture** (not real content) ⁶ | 10 approved, 10 with 2 Examples each, 10 with an Explanation, 0 with a Matcher Rule, 0 Suspended | 0 | 0 | 0 | 0 | 10 |

1. **Seed.** These are counted from upstream with the parsers' own rules: hanabira `grammar_json/grammar_ja_<N>_full_alphabetical_0001.json` at HEAD `1462bb3` (2026-09-24), and the Tanos list pages at the Wayback snapshot `2020` (`slices/import/sources/grammar-seed/download.ts`, `hanabira.ts`, `tanos.ts`). The totals match the counts that #191 recorded from the local DB after the seed (N5 176 · N4 174 · N3 195 · N2 254 · N1 316), and the 828 hanabira points in [grammar-points.md](../grammar-points.md). `seed.ts` writes every point `draft`, with `matcherRule: null`, no `japaneseExplanation` row and no `example` row. The level is a draft List Level Candidate. A Tanos point also has an empty meaning and no formation. Every hanabira point has 4 example Sentences.
2. **The #191 progress comment, 2026-11-22**, read from the owner's local DB. Round 1 ran `grammar-fields` on the first 50 points by id at N5 and at N4 (`pnpm content:generate --points 50`). Results: N5 5 approved, 1 failed, 44 open. N4 2 approved, 11 failed, 37 open. The other 250 seeded N5/N4 requests are open with nothing queued. Nothing has been reported since rubric v3 (#318) merged.
3. **Suspended** means the point has no approved, non-retired `example` row (`isSuspended` in `core/content-graph/src/authoring/authoring.ts`; `suspended` in `core/content-graph/src/read.ts`). Nothing in the seed or the grammar-fields kind creates `example` rows. Approving a point approves its hanabira demonstrates links, but a link is not an Example. Grammar Point Examples come only from the `examples` kind (`slices/content-generation/kinds/example-sentence`), and `request-level.ts` opens that kind only for **approved** points. The Tatoeba Examples import (`slices/import/sources/examples`) covers only N5 Words and Kanji. So all 7 approved points are still Suspended, unless the examples stage ran after the report, which nothing records.
4. **Japanese Explanation** comes from the `explanation` kind. `request-level.ts` also opens it only for approved points, after grammar-fields. #191 says round 2, which includes Examples and explanations, "waits on approved points".
5. **Matcher Rule.** It is written by the grammar-fields generator, so only points that have had a Generation Run can have one. That makes 100 at most. A rejected rule is redrafted into the same point. The approved ones are only the 7 approved points.
6. **Fixture.** `core/content-graph/src/fixture/n5.ts` holds 10 N5 Grammar Points (〜です … 〜ません). All are `approved`, each with a Japanese Explanation, 2 approved Examples with answers and approved demonstrates links, and `matcherRule: null`. `slices/import/server/import-all.ts` refuses to import real content into a database that holds the fixture.

## What blocks the rest

The order is fixed by `slices/content-generation/server/request-level.ts`. Each stage finds targets only after the stage before it is approved: **grammar-fields → examples + explanation → dialogue → Batch Texts**. A Grammar Point stops being Suspended only after the examples stage.

1. **grammar-fields approval rate (#191, #318).** Under rubric v2, 7 of about 160 gemma4:12b drafts were approved, and 0 of 18 Sonnet 5.5 drafts. Most rejections came from two criteria: "formation builds every form" and "no form a learner would meet is missing". #318 (merged 2026-11-22) adds `rubrics/grammar-fields/v3.md`, which asks for the title and **main** form and the **most common** forms. No run under v3 has been reported. The 12 failed requests have to be reopened, and the 250 unqueued N5/N4 requests have to be queued. N3–N1 (765 points) have not had a run.
2. **Generator throughput (#316, #191).** All generation is local: gemma4:12b on Ollama with an RX 6700 XT, and Opus 5.5 as reviewer through `claude -p`, because there is no `ANTHROPIC_API_KEY` (#191, [ADR 0016](../adr/0016-local-llm-providers-for-content-generation.md)). #316 makes Ollama take one request at a time, because parallel jobs passed the 300 s headers timeout. The #191 estimate for the full seed is about 6 h unattended. That figure was measured on dialogues, before the low approval rate added retries, and it covers one stage only. Every point needs at least three stages, and each rejection uses another attempt.
3. **Tanos duplicates are never merged.** The seed asks for a `merge_proposal` per hanabira point. The kind only adds a `merge proposal` queue entry (`slices/content-generation/kinds/proposals/merge.ts`), and nothing in `core/` or `slices/` reads `tanosId` to merge or retire a point. The 287 Tanos points therefore stay as separate draft Grammar Points. `request-level.ts` includes them in grammar-fields, so the generator fills in fields for patterns that hanabira already has. Unless merges are decided first, the real count after approval is likely nearer 828 than 1,115.
4. **The Matcher Rule check passes with no Examples.** `checkGrammarFields` checks the rule against the point's own `example` rows (`checkMatcherRule` in `core/content-graph/src/authoring/checks/explanation.ts`). At grammar-fields time a seeded point has none, so the check passes vacuously, and only the reviewer judges the rule against the hanabira links. Approved Matcher Rules are therefore unproven against Sentences until the matcher runs (`slices/import/sources/matcher-runs`).
5. **A Japanese Explanation is not part of the approval gate.** [grammar-points.md](../grammar-points.md#fields) lists it as required for approval. In code, the point is approved without one (`missingFields` doesn't check it), and the explanation is generated afterwards as its own unit. An approved point can exist without an explanation.
6. **#302 does not block grammar.** It covers Reading checks: kana spellings of batch items, earlier-item reuse and length, and Word level data. It affects Batch Texts, which come after grammar.
7. **#285 is not on this path.** Message Batches and prompt caching apply only to the Anthropic provider (#285 says so, against [ADR 0016](../adr/0016-local-llm-providers-for-content-generation.md)). The local Ollama/`claude -p` setup doesn't use them.

## For the build plan

Grammar content is a **blocker**, not something already in place. No real Grammar Point at any level can be studied today: all are Suspended. Before the pivot can show learned grammar in texts at N5, these steps have to happen:

1. Resume round 1 under rubric v3 and measure its approval rate.
2. Decide the hanabira↔Tanos merges, or retire the Tanos points, so that duplicate work stops.
3. Run examples and explanation for each approved point.

N4 follows the same path. N3–N1 have not been started.
