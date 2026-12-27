# Import and refresh pipeline

Decided in [#23](https://github.com/LorexGitHub/ibbun/issues/23). Terms follow [CONTEXT.md](../CONTEXT.md). The shape of the data is in [content-graph.md](content-graph.md); why IDs work the way they do is in [ADR 0002](adr/0002-own-ids-and-override-layer.md) and [ADR 0004](adr/0004-owned-sub-entry-ids-and-derived-links-as-cache.md).

## Schedule

| Dataset | Upstream | Cadence | Why |
|---|---|---|---|
| JMdict, KANJIDIC2 (+ KRADFILE) | jmdict-simplified release (published every Monday) | Monthly, first Monday of the month | EDRDG licence: web dictionary servers must update at least monthly |
| Tatoeba sentences, translations, `jpn_indices` | `downloads.tatoeba.org/exports` (Saturday 06:30 UTC) | Weekly, after the export | Sentence corrections and author credits |
| yomitan-jlpt-vocab (Tanos Words → JMdict) | GitHub release | Checked weekly, applied only on a new release | Word Level Candidates ([jlpt-levels.md](jlpt-levels.md)) |
| Tanos kanji lists | In the repo, extracted from Wayback Machine snapshot `20200117222855` (tanos.co.uk is gone, and web.archive.org refuses Node) | Once: tried daily until KANJIDIC2 is in, then never again | Kanji Level Candidates ([jlpt-levels.md](jlpt-levels.md)) |

Refreshes run as scheduled `worker` jobs (SQS) owned by the `import` slice. No human starts them.

### Circuit breaker

A refresh applies on its own unless it would do any of the following. Then it stops before apply, and the Import Run waits for the supervisor in the Content Approval queue.

- Retire or change more than **0.5%** of a dataset's records.
- Send more than **50** Approved Examples back to Draft.
- Retire any Grammar Point or Word that has a JLPT Level and no successor.
- Change the current JLPT Level of more than **100** records ([jlpt-levels.md](jlpt-levels.md#when-a-level-changes)).

The thresholds are config values, not code.

## One Import Run

Every refresh, scheduled or replayed, is an **Import Run**: dataset, upstream version, checksum of the upstream files, status, counts. All Provenance written by the run points at it.

1. **Stage.** Fetch the upstream files and parse them into a normalised snapshot in staging tables. Parsing is the `import` slice's only job.
2. **Diff.** Compare the snapshot with the previous run's snapshot for the same dataset: keys added, changed and gone.
3. **Apply.** Many small transactions, through `content-graph/authoring.applySnapshot(dataset, run, records)`. The rules below live in that core function, not in the slice. See [Interrupted imports](#interrupted-imports).
4. **Report.** What was added, changed and Retired, which overrides went Stale or Orphaned, which Examples went back to Draft, which Grammar Points were Suspended, and whether the breaker tripped. The report links into the Content Approval queue, filtered to the run. The supervisor spot-checks it.

A rerun of the same upstream version changes nothing (idempotent).

### One at a time

Only one import or link rebuild runs at a time, across every machine that uses the database. `pnpm content:import`, the import task and the worker's import jobs each take the **Import Hold** first (`slices/import/server/hold.ts`).

- A second one is refused before it does any work. The message names the machine and the task that have the hold, and when it ends if that machine crashed.
- The holder renews the hold every minute. It expires 5 minutes after the last renewal, so a crashed machine blocks the others for at most 5 minutes.
- Every write checks the hold inside its own transaction and locks it until the write is committed. A machine whose hold expired is refused at its next write, even if no other machine has taken over. A new holder waits for a write that began in time.
- `pnpm content:publish` does not take the hold yet.

### What is kept

- The normalised snapshot of the latest run per dataset, in Postgres. Diffing and override checks need it.
- The raw upstream files of the last 3 runs per dataset, on a Docker volume, so a run can be replayed. Older raw files are deleted.

## Interrupted imports

Aurora DSQL allows 3,000 changed rows, 10 MiB and 5 minutes per transaction, so an import runs in steps of about 1,000 rows.

- The circuit breaker judges the whole run first, from a preview that writes nothing. A first import is released, so it has no preview.
- The Import Run is `applying` until its last step, which marks it `applied`. Each step commits its records together with its place in the run (`content_graph.import_progress`).
- Running the same import again continues at that place. The breaker is not asked again.
- If upstream has moved on, the new version supersedes the unfinished run and starts over. The rules skip what is already right.
- A dataset is refused while the one it is built on is unfinished: Tatoeba and yomitan after JMdict, Tanos after KANJIDIC2.
- The snapshot changes its version after its last records.
- The level rebuild records its process version last. The grammar seed marks its two Import Runs `applied` last.

**What Learners can see meanwhile.** Imported records arrive Approved, so a partly imported dataset shows new and changed records next to ones not yet updated. Records that upstream dropped stay visible, because retiring comes last. A record and its forms, readings, senses and links are written in one step, and a successor exists before anything points at it, so no link leads to a missing record. Levels are old or missing until the level rebuild. The credits page names every source but shows no new version for the unfinished one. An interrupted derived-link rebuild can leave some Word links missing until it runs again.

## Mapping upstream changes

Every record is found through the `source_key` table: (dataset, upstream key) → ibbun ID. Upstream keys: JMdict `ent_seq`, the Kanji literal, the Tatoeba sentence id. yomitan-jlpt-vocab rows point at JMdict `ent_seq`.

### New key

A new record with a new ibbun ID. Its approval state is the default for its source (JMdict and KANJIDIC2 Approved, Tatoeba Draft).

### Key gone: deletion or merge

JMdict publishes no merge records: a merged or deleted entry just disappears. So:

1. The record is **Retired**.
2. **Successor detection.** If every (written form, reading) pair of the gone entry now appears in exactly one surviving entry, a **superseded by** link to that entry is recorded. It is a derived link and arrives Approved. Otherwise there is no successor.
3. If there is a successor:
   - Its current JLPT Level is copied to the successor as a **Draft Editorial** Level Candidate ([jlpt-levels.md](jlpt-levels.md)).
   - Its overrides become Orphaned (below), with the successor suggested as the new target. Nothing moves on its own.

Words are dictionary data, not Study Items ([ADR 0019](adr/0019-grammar-points-are-the-only-study-item.md)), so no Learner progress hangs off them. Sentences that used the Retired Word are re-linked when their `sentence uses word` links are rebuilt. Nothing is shown to the Learner.

### Key split

JMdict keeps the old `ent_seq` on one half and gives the other half a new one. The kept half is a changed record; the new half is a new Word. Nothing else is needed.

### Key changed

The record keeps its ibbun ID. The imported data is replaced wholesale, then matched inside the record:

- **Written forms and readings** have ibbun IDs and are matched by their text, which is a natural key.
- **Senses** have ibbun IDs and are matched by a fingerprint (part of speech plus normalised glosses), falling back to closest similarity above a threshold. A sense with no confident match gets a new ID. The records hanging off the old sense (Sentence uses Word links that name it, overrides) go back to Draft and are queued with reason `unmatched sense`. They are never re-pointed silently.

## Overrides

Each override stores the upstream value it replaced ("based on"). After the imported data is replaced:

| Upstream since the override | Result |
|---|---|
| Unchanged | Re-applied silently |
| Changed | Still applied, marked **Stale**, queued. Upstream may have fixed the same thing |
| Target gone (record Retired, sense unmatched) | **Orphaned**: kept, inactive, queued with a suggested target if there is a successor |

Overrides are never deleted. They mark where ShareAlike material ends and our own content starts.

## Tatoeba

- **Scope.** Only Japanese Sentences with at least one English translation. One translation is chosen by a fixed rule: the lowest translation id whose owner is a native English speaker, otherwise the lowest id. If it disappears, the rule picks the next one, and that counts as a translation change. Revisit when more languages arrive.
- **Text changed.** Tokens are rebuilt. For each Example on the Sentence: if the old target text still appears exactly once, its span is moved and it stays Approved; otherwise it goes back to Draft.
- **Translation changed.** Every Example on the Sentence goes back to Draft, because the translation is part of what was approved.
- **Sentence deleted.** Retired.
- **Author changed.** Credit data updated only.

## Derived links

Derived links (Sudachi-derived Sentence uses Word, superseded by) are a cache of a process version plus its inputs. Nothing points at them, so rebuilds **replace** them instead of retiring them.

- **Incremental rebuild** when a record's input hash changes.
- **Full rebuild** when the process version changes, for example a SudachiDict upgrade.

**Sentence uses Word:** where `jpn_indices` covers a Sentence, it wins, because it is sense-level and its tokens can be human-checked. Sudachi supplies token readings for every Sentence, and links only for Sentences `jpn_indices` doesn't cover. Reading fixes are overrides.

## Suspended Grammar Points

When a refresh leaves a Grammar Point with no Approved Example, it is **Suspended**: not due and not offered in Learn. A generation request for new Examples is queued automatically, and the point comes back as soon as one is approved ([ADR 0028](adr/0028-hanabira-is-published-from-a-reviewed-list.md)).

## The queue

Everything a refresh flags goes into the one Content Approval queue, tagged with a reason: `stale override`, `orphaned override`, `example redrafted`, `superseded`, `unmatched sense`, `suspended`, `breaker tripped`.
