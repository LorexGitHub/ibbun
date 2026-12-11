# Learners generate their own practice once a level is cleared
- Status: Accepted- Date: 2026-11-05

> **Amended 2026-11-30** by [What clears a level once Kanji are gone](https://github.com/LorexGitHub/ibbun/issues/324): Kanji are no longer Study Items ([ADR 0019](0019-grammar-points-are-the-only-study-item.md)), so a Cleared Level is now a JLPT Level whose every levelled Grammar Point is Known, leaving out Suspended and Retired ones. Listening dialogues are gone, so Practice Texts are Reading Passages only. See [Amendment: Grammar Points clear a level](#amendment-grammar-points-clear-a-level).

> **Changed 2026-11-30** by [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md): the Batch Text is the main-flow text; the Practice Text stays the Learner-requested extra. Practice Texts and Cleared Level are now specified in [batch-text.md](../batch-text.md#practice-texts).

Once a Learner has a **Cleared Level** (every levelled Kanji of it Known), they can generate Reading Passages and listening dialogues for that level whenever they like, up to 5 in any rolling 24 h ([batch-text.md](../batch-text.md#practice-texts), formerly listening.md). This is a supervisor requirement. A Learner who has finished a level's Kanji has run out of new material at that level, but should keep reading and listening at it, and the shared pool of passages and clips is finite.

A Practice Text is practice only. It is not a Study Item, has no Mastery and never feeds the scheduler. It goes through normal Content Approval, exactly as a Batch Text does ([ADR 0008](0008-batch-texts-generated-per-learner.md)), so there is still one trust level for everything shown to Learners.

The Learner picks from fixed options (level, kind, type, length, topic). There is no free-text prompt. That keeps Learner input out of the LLM prompt, so there is no prompt injection, and every output can be checked against known rules.

## Considered Options

- **Gate on every Study Item of the level being Known.** That would be stricter, but it is unreachable in practice: hundreds of Words per level, some always Relearning. The Kanji are the level's backbone, and the supervisor chose them.
- **Gate on items being introduced, not Known.** Then a Learner could rush through Learn just to unlock generation, without having remembered anything.
- **A free-text topic or prompt.** It is more fun, but it puts Learner text into the prompt and makes the output unpredictable.
- **Make generated dialogues Listening Clip Study Items.** They would join the Learner's Reviews, but Study Items are shared content in the Learning Path, and these are private. They are stored as Reading Passages with `form: dialogue` instead.

## Consequences

- One more Learner-triggered LLM cost. It is bounded by a per-Learner limit and by the Learner-triggered budget pool from #39.
- `progress` gains Practice Text records and the pure `isLevelCleared()` function.
- Reading Passages gain a dialogue form and comprehension questions of their own, separate from Examples.
- A new core job contract, `practice.generate`, the fourth exception to "the slice that enqueues a job owns its handler".

## Amendment: Grammar Points clear a level

Decided in [What clears a level once Kanji are gone](https://github.com/LorexGitHub/ibbun/issues/324), on [Map: grammar points and whole texts, N5–N1](https://github.com/LorexGitHub/ibbun/issues/319).

With Grammar Point the only Study Item, a level is cleared when **every levelled Grammar Point of it is Known**, leaving out Suspended and Retired ones. This is the rule the original options rejected for Words, but it is reachable for grammar: about 170–320 points per level, not thousands of Words, and Known never lapses, so a point in Relearning still counts. Placement claims count, as they do for Known everywhere.

- **A level with no studyable Grammar Point is not cleared.** Today every seeded point is Suspended, so no level can be cleared until grammar content is approved ([How Grammar Point content gets from draft to studyable](https://github.com/LorexGitHub/ibbun/issues/333)).
- **Unlevelled is never cleared.** It has no level to generate practice at.
- **Once cleared, it stays cleared.** A Grammar Point approved into the level later does not take the Cleared Level away. `isLevelCleared()` is a pure check over the current points, so the first time it passes must be recorded in `progress`.
- **The gate stays.** Practice Texts still need a Cleared Level; how Practice Texts relate to the texts in the main flow is decided in [What a text is in the main flow](https://github.com/LorexGitHub/ibbun/issues/323).

Considered: a share of the level's points Known (say 90%), which tolerates a few awkward points but needs a threshold nobody can justify; every point introduced, rejected above for the same reason as before; and dropping the gate, which removes the cost bound the supervisor asked for.
