# ADR 0027: A Batch Text comes every N Learn batches, in texts of 4–5 Grammar Points

- Status: Accepted
- Date: 2026-12-19
- Decided: by the owner on 2026-12-18, after a prompt lab in the `proto/checkpoint-text` worktree
- Changes: [ADR 0026](0026-batch-text-generation-on-bedrock-mantle.md) and [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md), where a Batch Text follows each Learn batch
- Issue: [#502](https://github.com/LorexGitHub/ibbun/issues/502)

## Context

[ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md) and [ADR 0026](0026-batch-text-generation-on-bedrock-mantle.md) generate one Batch Text per Learn batch, using every Grammar Point of the batch. The prompt lab showed that more than 5 Grammar Points in one text makes forced sentences and more errors. It also showed that 4–5 points make a text that reads well.

## Decision

- A Batch Text set comes **after every N completed Learn batches**, not after each one. N is the Learner preference `batchTextEvery`: **3** (default) or **5** ([accounts.md](../accounts.md#learner-preferences)).
- The set covers **every Grammar Point of those N batches**, split into texts of **4–5 points**. The split keeps a batch together where it can, and groups points whose situation tags fit one Setting ([batch-text.md](../batch-text.md#splitting-the-points-into-texts)).
- A text is still generated, checked, reviewed and shown with a Confidence as in ADR 0026. Each text has its own level.
- The quota of 5 Batch Texts per Learner in 24 h counts **texts**, not triggers.

## Consequences

- Batch size is a Learner setting, and a Learn batch may have more than 5 points, so one trigger can make up to about 5 texts, which is the whole daily quota. A Learner who triggers twice in a day may get no text the second time. Their Learn flow goes on as normal.
- The cost per text is unchanged, and a text still covers 4–5 points, so the number of texts per Learner stays about the same.
- The Batch Text record stores the text's Grammar Point IDs and the trigger it belongs to, not one batch.
- The job contract in core `content-graph` gains the grouping function, because `learn` splits the points and cannot import `content-generation`.

## Considered Options

- **A text after each batch, 5 points at most.** Batches that are smaller than 4 points make thin texts, and larger ones force a split anyway.
- **One text for all N batches.** More than 5 points: the forced, error-prone sentences the lab found.
- **A free number for N.** More settings to test, and the lab covered only 3 and 5.
