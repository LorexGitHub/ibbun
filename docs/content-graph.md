# Content Graph schema

Decided in [#12](https://github.com/LorexGitHub/ibbun/issues/12). Terms follow [CONTEXT.md](../CONTEXT.md). This document fixes the *shape* of the graph. Field-level detail for Grammar Points is in [grammar-points.md](grammar-points.md) (#20), answer data on Examples in [review-answer-model.md](review-answer-model.md) (#18), and import and refresh mechanics in [import-pipeline.md](import-pipeline.md) (#23).

## Principles

- **Facts only, no order.** The graph holds stable facts about Japanese. Anything about sequence, unlocking or prerequisites belongs to the Learning Path ([learning-path.md](learning-path.md)), even when it looks like a fact.
- **Shared and the same for everyone.** Learner-written content (own Sentences, notes) never lives in the graph. It lives in the Learner's data and points into the graph.
- **Every record has** a ibbun-owned ID, Provenance, an approval state (`draft` → `approved` | `rejected`) and a retired flag. Learners see only approved, non-retired records. Nothing is hard-deleted ([ADR 0002](adr/0002-own-ids-and-override-layer.md)), except derived links, which are a rebuildable cache ([ADR 0004](adr/0004-owned-sub-entry-ids-and-derived-links-as-cache.md)). The one exception was the pivot: Kanji, Word and Listening Clip study data was deleted once, because no Learner outside the team had studied it ([ADR 0019](adr/0019-grammar-points-are-the-only-study-item.md)).

## Storage shape

A hybrid layout:

- One shared `study_item` table: id, type (`grammar_point`, a closed list of one, [ADR 0019](adr/0019-grammar-points-are-the-only-study-item.md)), approval state, retired flag, Provenance.
- A `word` table and a `kanji` table with their own keys, outside `study_item`. Word IDs stayed the same when Words stopped being Study Items.
- A `level_candidate` table: (Grammar Point, Word or Kanji, level, kind `editorial` | `list` | `derived`, approval state, retired flag, Provenance). The current JLPT Level is a derived view over it ([jlpt-levels.md](jlpt-levels.md)).
- A detail table for Grammar Points.
- `sentence` and `reading_passage` are separate tables, outside `study_item`.
- Typed link tables, one per link type.
- A `source_key` mapping table: (dataset, upstream key) → ibbun ID.
- ibbun IDs *inside* a Word too: each written form, reading and sense has its own ID, kept across refreshes ([ADR 0004](adr/0004-owned-sub-entry-ids-and-derived-links-as-cache.md)). Sentence uses Word links and overrides point at these IDs, never at positions.
- An `override` table: (record, field, value, based-on upstream value, state `active` | `stale` | `orphaned`, Provenance), applied on top of the imported data.
- An `import_run` table: dataset, upstream version, checksum, status, counts. Import Provenance points at it.

## Nodes

| Node | Study Item? | Source | Holds |
|---|---|---|---|
| **Grammar Point** | yes | hanabira and Tanos, merged and seeded once, then Content Approval ([grammar-points.md](grammar-points.md)) | title, forms, formation, register, English meaning, **Japanese Explanation**, notes, Matcher Rule |
| **Word** | no, dictionary data | JMdict (all ~219k entries) | one entry: written forms, readings, senses (English glosses), priority tags |
| **Kanji** | no, a fact table | KANJIDIC2 and the Tanos Kanji list | the character, its jōyō grade and its JLPT Level. Nothing else |
| **Sentence** | no | Tatoeba and hanabira (arrive `draft`), generated | Japanese text, one English translation (more languages later), token list with readings from Sudachi (rebuilt when the text changes; reading fixes go in as overrides) |
| **Reading Passage** | no | authored or generated | title, ordered Sentences |

Words and Kanji are never Learned, Reviewed or Known. Texts and checks read them: Sentence levels come from Word levels, Reading shows Word glosses, and the Japanese Explanation check reads each Kanji's grade and level.

## Links

| Link | Carries | Origin |
|---|---|---|
| Sentence **uses** Word | form, reading, sense, character span | Tatoeba `jpn_indices`, or derived by Sudachi |
| Sentence **demonstrates** Grammar Point | character span | hanabira examples, Matcher Rule proposals or generated (draft → approval, [grammar-points.md](grammar-points.md)) |
| Reading Passage **contains** Sentence | order | authored |
| Grammar Point **relates to** Grammar Point | kind (see also, contrast), comparison text | authored or generated |
| Retired Word **superseded by** Word | — | derived on refresh (#23) |

There are no prerequisite or ordering links.

**Derived links** come from a deterministic process. Their Provenance says "derived by process X, version Y". They arrive `approved` and are rebuilt whenever their inputs change. A rebuild replaces them; they are not retired, because nothing points at them. Links produced by a model or a pattern match arrive `draft` and go through Content Approval.

## Example

An **Example** is its own record: a Sentence, the Grammar Point it reviews, and the target span, which is blanked. It has its own approval state. Answer data (Accepted Answers, Alternates, Known Wrong Answers and a hint) hangs off the Example. See [review-answer-model.md](review-answer-model.md). Most Sentences that use a pattern are *not* Examples of it.

An Example can only be approved if its Sentence has an English translation **and** its Grammar Point has a Japanese Explanation. This is needed because a Learner may turn off either one ([review-answer-model.md](review-answer-model.md#approval-rule)).

A Grammar Point without an approved Example or without an approved Japanese Explanation can't be reviewed. It is **Suspended**: not due and not offered in Learn until both are approved ([ADR 0022](adr/0022-grammar-points-made-studyable-level-by-level.md)).

## JLPT Level

- Each Grammar Point, Word and Kanji has **one** current JLPT Level, or is **Unlevelled**. It is computed from **Level Candidates**, each with its own Provenance, ranked Editorial > List > Derived, so re-tagging never touches the record. Sources and rules are in [jlpt-levels.md](jlpt-levels.md) (#22).
- Only Grammar Points with a level are offered by default. Unlevelled ones are studied only when a Learner makes Unlevelled an Active Level.
- Sentences and Reading Passages have **computed** levels: the highest level among the Words and Grammar Points they link to, ignoring Unlevelled Words. Each Sentence also stores its unlevelled Word count. This also implements the #4 check that a Sentence's vocabulary is at or below its level.

## Provenance

Provenance is on every node, link, Level Candidate and override. It holds:

- the source: a dataset and version or import run, `derived` with process and version, or `generated` with model, prompt-template version and Generation Run ([content-approval.md](content-approval.md#provenance-of-generated-content))
- the licence, from a closed list ([licensing.md](licensing.md#approved-licences))
- credit data: author (Tatoeba username) and source URL
- the inputs: the records an override, Example or generated record was made from, including any text placed in a generation prompt

Approval is recorded separately, as append-only Approval Decisions; a record's approval state is its latest one ([content-approval.md](content-approval.md#approval-decisions)).

Provenance is internal. Learners see the **Attribution** computed from it. The licence and Attribution of a record are computed from its own source plus its inputs ([licensing.md](licensing.md), #19).
