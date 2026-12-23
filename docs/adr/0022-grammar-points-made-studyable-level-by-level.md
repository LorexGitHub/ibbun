# ADR 0022: Grammar Points are made studyable level by level, from hanabira's own Sentences

- Status: Accepted; the studyable rule and how hanabira's Sentences become Examples are superseded by [ADR 0028](0028-hanabira-is-published-from-a-reviewed-list.md)
- Date: 2026-11-30
- Decided in: [How Grammar Point content gets from draft to studyable](https://github.com/LorexGitHub/ibbun/issues/333), on [Map: grammar points and whole texts, N5–N1](https://github.com/LorexGitHub/ibbun/issues/319)

After [ADR 0019](0019-grammar-points-are-the-only-study-item.md), Grammar Points are all a Learner studies, and none of the 1,115 seeded points can be studied yet ([research for #321](https://github.com/LorexGitHub/ibbun/blob/research/grammar-content-completeness/docs/research/grammar-content-completeness.md)). Only 7 are approved, all are Suspended, and the pipeline has four gaps: it never applies hanabira↔Tanos merges, so 287 Tanos duplicates get generated too; it ignores hanabira's 3,310 example Sentences when making Examples; a point can be approved, and even studied, without a Japanese Explanation; and the Matcher Rule check passes when a point has no Examples, which is always at that stage.

So:

- **Merge first.** Grammar-fields generation does not start on a Tanos point until its merge proposal is decided. An approved merge keeps the hanabira point, adds the Tanos level as a List Level Candidate on it (so the level rule in [grammar-points.md](../grammar-points.md#jlpt-level) applies), records the Tanos list in its Provenance, and Retires the Tanos point. A Tanos point with no hanabira match stays its own Grammar Point.
- **hanabira's Sentences become Examples first.** When a point is approved, the examples stage turns its approved demonstrates-link Sentences into Examples (target span and answer data generated, then approved as usual) and generates new Sentences only to top up to the Example target.
- **Studyable means an approved Example and an approved Japanese Explanation.** Suspended now covers both. Approving the Grammar Point itself does not wait for either, which matches the code and splits the work into units the reviewer can judge alone.
- **The Matcher Rule is checked against the point's own Sentences.** That is its approved demonstrates-link Sentences, not only its Examples. A point with none (most Tanos-only points) is approved without a rule, and the rule is drafted again once it has Examples. The rule is not needed to study a point: it only proposes links, now mainly to find the point inside texts.
- **One level at a time, N5 first, locally.** Each level runs every stage (merges, grammar-fields under rubric v3, examples and explanations) until its points are studyable, before the next level starts. Generation stays on the local providers of [ADR 0016](0016-local-llm-providers-for-content-generation.md). The Message Batches work (#285) is not on this path.

## Considered Options

- **Retire every Tanos point unmatched or not.** Fewer points to generate, but it drops the Tanos-only patterns (about 40–70 per level) that hanabira lacks.
- **Generate every Example from scratch.** One code path, but it pays for 3,310 Sentences hanabira already wrote and that are already linked to the right point.
- **Require the Japanese Explanation to approve the Grammar Point,** as grammar-points.md said. One gate instead of two, but one rejected explanation would then hold back approving the point's fields, and Examples can't be generated until the point is approved.
- **Keep the Matcher Rule required for approval.** Tanos-only points could then never be approved, since they have no Sentences to test a rule against.
- **All levels breadth-first, stage by stage.** Uses the generator evenly, but nothing at any level becomes studyable until every level's earlier stages finish.
- **Pay for the Anthropic API** (about $30 for the seed per ADR 0016). Faster, but the owner wants no spend; the local pipeline can be swapped for it later without changing these rules.

## Consequences

- `isSuspended` in core `content-graph` also checks for an approved Japanese Explanation.
- The examples stage reads approved demonstrates links before it generates.
- `request-level.ts` holds grammar-fields for Tanos points with an open merge proposal, and a merge decision has a handler that applies it.
- `checkMatcherRule` runs against demonstrates-link Sentences and fails closed when there are none.
- N5 is the first level a Learner can really study; N4 follows. Time per level is measured on the N5 run before planning the rest.
