# JLPT N3, N2 and N1 Grammar Points

A merged list of N3–N1 Grammar Points from the two sources [licensing.md](../licensing.md) approves for grammar. It is input for generating example sentences, so it holds patterns only, no sentences. Terms follow [CONTEXT.md](../../CONTEXT.md); the merge rules follow [grammar-points.md](../grammar-points.md).

## Sources

| Source | Licence | What was read |
|---|---|---|
| hanabira | CC BY 4.0, link to https://hanabira.org required | `grammar_json/grammar_ja_N3_full_alphabetical_0001.json`, `…_N2_…` and `…_N1_…` from https://github.com/tristcoil/hanabira.org-japanese-content at commit `1462bb37f0eb229fea58a18eb4855428bdbffa25` |
| Jonathan Waller, Tanos | CC BY, version unstated ("credit my site", link back) | The grammar list pages in the 2020 Wayback snapshot: https://web.archive.org/web/2020id_/http://www.tanos.co.uk/jlpt/jlpt3/grammar/, `…/jlpt2/grammar/` and `…/jlpt1/grammar/` |

These are the same files and URLs the import slice reads (`slices/import/sources/grammar-seed/download.ts`). The repo holds no raw copy, so they were downloaded on 2026-12-13. The Tanos N1/N2 "grammar usage" pages (Kanzen Master content) were not used, nor any textbook or Bunpro material.

## Levels are estimates

The JLPT has published no official grammar list since the 2010 revision. hanabira's levels are its authors' assignment. Tanos's lists come from the pre-2010 test; Waller estimated the N3 split and N2 is the old level 2. When hanabira and Tanos disagree, the row keeps hanabira's level and says so in notes, per the level rule in [grammar-points.md](../grammar-points.md#jlpt-level).

## Counts

| Level | Rows |
|---|---|
| N3 | {N3} |
| N2 | {N2} |
| N1 | {N1} |
| Total | {TOTAL} |

- {HN} hanabira points and {TN} Tanos entries were read.
- {MERGED} rows are hanabira points that Tanos also lists (sources `hanabira, Tanos`). {TM} Tanos entries were merged into them.
- {HONLY} rows are hanabira-only and {TONLY} rows are Tanos-only.

## How to read the tables

- **pattern**: the hanabira title with slot words (Noun, Verb, A, B) replaced by `～`, or the Tanos title.
- **reading**: hiragana, only where the pattern has kanji.
- **meaning**: a short gloss. For hanabira rows it is cut down from hanabira's `short_explanation`. Tanos list pages carry no meanings, so Tanos-only glosses were written for this list.
- **source ids**: `h:<level>/<index>` is the entry's position in that level's hanabira file (0-based, the same key the import uses). `t:<id>` is the Tanos `grammarid`.
- **notes**: level disagreements, near-duplicates, and the `Tanos only` flag. Rows with no `Tanos only` flag and source `hanabira` are hanabira-only.
- Rows are sorted by kana code point (gojūon, with voiced kana next to their base), ignoring `～` and punctuation.
- hanabira lists some patterns at two levels and some twice in one level. Each listing is its own row, flagged in notes; a reviewer decides which to keep.
- Matching was by normalised pattern, plus a hand-made alias table for variants (によると / によれば, ず / ずに, て初めて / てはじめて). A Tanos entry can merge into more than one hanabira row.
