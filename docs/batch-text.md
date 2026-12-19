# Batch Texts

Decided in [#31](https://github.com/LorexGitHub/ibbun/issues/31). Terms follow [CONTEXT.md](../CONTEXT.md). Why each Learner gets their own generated text is in [ADR 0008](adr/0008-batch-texts-generated-per-learner.md), and why it is the main-flow text, read and never reviewed, is in [ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md). How a text is written, reviewed and given a Confidence is in [ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md). The JLPT passage formats are summarised in [research/jlpt-reading-formats.md](research/jlpt-reading-formats.md).

After each Learn batch, the Learner reads a short text that uses every Grammar Point in that batch, so they meet new grammar in context and not in isolation. The main flow is learn, then read. The aim is for Learners to read as much as possible and enjoy it.

Batches are unique to each Learner, because order is shuffled per Learner ([learning-path.md](learning-path.md)). A batch can mix levels; its level here is the hardest level among its items, with Unlevelled counting as the hardest. So the text is generated for each Learner when they pick the batch.

## Generation and Confidence

A Batch Text is not approved before the Learner sees it ([ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md)). It is written, checked and reviewed, and shown with a **Confidence**. Every model call goes to Amazon Bedrock through the Mantle endpoint in eu-north-1.

1. **Write.** Kimi K2.5 (`moonshotai.kimi-k2.5`) writes the text from the [prompt recipe](#prompt-recipe).
2. **Check.** The [automatic checks](#automatic-checks) run. On a failure, Kimi writes again with the failures as feedback, at most **2** times (config).
3. **Review.** DeepSeek V3.2 (`deepseek.v3.2`) reads the text for wrong conjugations, a Grammar Point used with the wrong meaning, and contradictory or illogical sentences. It only flags problems and never rewrites.
4. **Fix.** If the reviewer flags something, Kimi rewrites the text with the flags as feedback, and the rewrite must pass the automatic checks again.

| Confidence | Colour | When |
|---|---|---|
| High | green | It passed the checks and the reviewer flagged nothing |
| Medium | amber | The reviewer flagged something, and the fix passed the checks |
| Low | red | The fix failed the checks. The text is still shown |

If a batch Grammar Point is missing from the final text, the batch has no Batch Text.

A text costs about $0.005 ($0.0033 for Kimi, $0.0016 for the review), so about $1.50 per Learner for all of N5–N1.

## Storage

| What | Where | Notes |
|---|---|---|
| The passage, its Sentences (with English translations) and their links | `content-graph`, as a Reading Passage | Shared content, never deleted. Its Sentences can become Examples elsewhere, but only through their own approval |
| The **Batch Text** record: Learner, JLPT Level (or Unlevelled), the batch's Grammar Point IDs, the passage ID, its Confidence, and when it was read | `progress` | Learner data, so it stays out of the Content Graph. Additive change; `progress` → `content-graph` IDs is already allowed. A text with no read time is Unread |
| Lookups: Learner, text, the Word or Grammar Point opened, time | `progress` | Learner data, not Reviews |
| Comprehension Marks: Learner, text, Grammar Point, ✓ or ✗, time | `progress` | Learner data, not Reviews |

A Batch Text is not offered to other Learners.

## Flow

1. `learn` picks a batch. If the Learner already has **5** Batch Texts in the last 24 h (config, [accounts.md](accounts.md#llm-quotas)), the batch has no Batch Text and nothing is enqueued. Otherwise `learn` enqueues `batch-text.generate` with the Learner ID, level and batch item IDs. The job name and its Zod payload schema live in core `content-graph` (see [Wiring](#wiring)).
2. `content-generation` handles the job. It picks the earlier items, target length, passage type and setting, calls `llm`, and writes the Reading Passage through `content-graph/authoring` and the Batch Text record through `progress`.
3. `content-approval` runs the automatic checks and the reviewer, and the text gets its Confidence ([above](#generation-and-confidence)).
4. If no text with every batch Grammar Point comes out, the batch has no Batch Text. The failure is logged to the Content Approval queue so the supervisor can see the failure rate.
5. When the quiz ends, `learn` waits up to **20 s** (config) for the text and opens it. If it isn't ready, the screen says the text is still being prepared. The text is then Unread, and waits on Today and in Reading.

No text is stitched together from the batch's Examples: the Learner has just seen those Sentences.

## Wiring

`learn` is Learner-facing and can't import `llm`, so it can't own the handler. This is the one exception to "the slice that enqueues a job owns its handler" ([architecture.md](architecture.md#dependency-rules)): a job contract may live in core, so one slice enqueues and another handles.

| Slice | Does |
|---|---|
| `learn` | Enqueues the job, opens the newest Batch Text at the end of Learn |
| `content-generation` | Handles the job: generation and retries |
| `content-approval` | Automatic checks, the DeepSeek review, Confidence, failure log |
| `reading` | The reading session, Unread texts first, then the Learner's past Batch Texts per level, for rereading |
| `dashboard` | Shows Unread texts on Today |

## Automatic checks

Over Sudachi tokens:

- **Every batch item appears:** each batch Grammar Point's [Matcher Rule](grammar-points.md) matches.
- **Everything else is within reach** ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)):
  - Every Word has a JLPT Level at or below the batch's level. Knowing a Word doesn't count: Words are never Known.
  - Every other Grammar Point is Known to the Learner, or levelled at or below the batch's level.
  - For an Unlevelled batch, any levelled Word, and any Known or levelled Grammar Point, is allowed. Proper nouns and numbers don't count.
  - Kanji have no rule of their own: the Word they sit in bounds them.
- **Earlier items:** at least half of the earlier items given to the generator appear.
- **Length:** within the target range.
- **Known blind spots:** forms the writer often gets wrong, such as 泳ぐ forms, 静かにしないで, and 〜たことがある with a specific time. The list is config.

A batch Grammar Point the Learner skipped in Learn ("I know this", a `manual` Known) is not required. It is treated like any other Known Grammar Point.

The reviewer checks only what the automatic checks can't see: conjugations, each Grammar Point's meaning, and the logic of the text ([above](#generation-and-confidence)).

## Style

The generator uses the JLPT reading section's own passage types for the batch's level and rotates through them, so batches don't feel the same:

| Level | Passage types |
|---|---|
| N5, N4 | memo, notice, email, diary, short explanation |
| N3 | adds explanation and short essay (随筆) |
| N2, N1 | adds commentary and argument (評論, 主張) |
| Unlevelled | the N2/N1 list |

Prose only in v1. Tables (情報検索) and two-text comparisons (統合理解) don't fit a Reading Passage made of ordered Sentences, and need their own issue.

### Prompt recipe

Each text is a story of its own. There is no recurring cast and no running summary across texts ([ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md)).

- **Role:** a teacher who writes graded readers, told that learners copy what they read.
- **Grammar:** 4–5 Grammar Points per text. For each, the prompt gives its form, the situation it needs (for example "someone ASKS permission for their own action…"), and one example sentence picked at random from a pool of 3–5.
- **Story:** two named characters through one afternoon or evening, in time order.
- **Plot:** want, then problem, then solution. The problem causes any request or rule in the text.
- **Mistakes:** the prompt names kinds of mistakes, never with corrected sentences. A canned sentence in the prompt gets copied into every text.
- **Genre and setting:** code picks them, not the model.
- No self-planning step and no proofreading by the same model.

## Length

Length grows as the Learner works through a level.

- **Progress** in a level is the share of its Grammar Points this Learner has met in Learn, from 0 to 1.
- The **target length** moves in a straight line from the level's shortest exam passage length (短文) at 0 to its longest at 1 (長文, or 中文 at N5 and N4, which have no 長文).
- **Unlevelled** uses the number of Unlevelled Grammar Points met, in fixed bands (config), up to the N1 長文 length.
- All lengths and bands are config, one row per level, starting from the figures in [research/jlpt-reading-formats.md](research/jlpt-reading-formats.md).

### Earlier items

Besides the batch, the text brings back **earlier items**: Grammar Points of the same level the Learner met in earlier batches. Their number grows with length, so later texts reuse more of what came before.

- About one earlier item per 50 characters of target length (config).
- The weakest come first: Relearning, then Learning, then Young with the lowest stability, then the rest.

## Reading screen

Reading a text is a session ([ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md)).

- It opens at the end of Learn, after the quiz. It is **skippable** and never blocks Reviews: the batch already went into Reviews when the quiz passed. A skipped or late text is **Unread**.
- While a text is open the dock is hidden. The session ends on **Done for now**, which marks the text read and offers the next Unread text, or goes back to Today.
- A text is read, never reviewed. It has no graded question, doesn't feed the scheduler and shows no grade. Marking a Grammar Point as Known from a text still counts.
- The text's **Confidence** is shown: green, amber or red.
- Each Grammar Point the text demonstrates is highlighted: batch items with a tinted fill, earlier items with a dotted underline.
- Hovering a highlighted Grammar Point lets the Learner set a **Comprehension Mark**, ✓ or ✗, to say whether they understood it. It is Learner data in `progress`, not a Review.
- Tapping a Grammar Point shows its pattern, meaning and formation, with a link to the Grammar Point. If the Learner hasn't met it yet, it offers **Learn now**.
- Tapping a Word shows the Word, its reading, meaning and JLPT Level. A Word is dictionary data, so there is no Learn now.
- Each tap is a **Lookup**, logged as Learner data in `progress`. It is not a Review, and it never changes what is within reach ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)).
- Each Sentence's English translation is hidden until tapped.
- Texts are not read aloud: there is no Sentence Audio or player.

Outside a session, Reading is a library-style list: Unread texts first, then earlier Batch Texts per level, then the Learner's Practice Texts.

## Practice Texts

Once a Learner has a **Cleared Level**, they can generate their own Reading Passages for it, as often as the limit allows. Why is in [ADR 0013](adr/0013-practice-texts-after-a-cleared-level.md). A Practice Text is read like a Batch Text, in the same session, but it is not part of the main flow.

### Cleared Level

A JLPT Level is cleared for a Learner when **every levelled Grammar Point of that level is Known** to them ([ADR 0013, amended](adr/0013-practice-texts-after-a-cleared-level.md#amendment-grammar-points-clear-a-level)). Suspended and Retired Grammar Points don't count, a Grammar Point in Relearning still counts, and Placement claims count. Being introduced in Learn is not enough.

- A level with no studyable Grammar Point is not cleared.
- Unlevelled is never cleared.
- Once cleared, a level stays cleared, even when a Grammar Point is approved into it later.

`isLevelCleared(levelGrammarPointIds, knownIds)` is a pure function in core `progress`. The caller reads the level's Grammar Points from `content-graph`. Because the check runs over the current points, `progress` records the first time it passes.

### What the Learner chooses

On a Generate screen:

- a cleared level;
- the JLPT passage type ([jlpt-reading-formats.md](research/jlpt-reading-formats.md)), or "any";
- the length: short, medium or exam length;
- an optional topic from a fixed list (仕事, 旅行, 学校, …).

There is **no free-text prompt**, so nothing a Learner types reaches the LLM.

### Content rules

The same checks as Batch Texts ([above](#automatic-checks)), at the chosen level: every Word at or below it, every other Grammar Point Known or at or below it. The generator is given the Learner's **weakest Known Grammar Points** of that level (lowest FSRS stability first) and must use at least half of them.

### What a Practice Text is

- **Practice only.** It is not a Study Item, gets no Mastery and never feeds the scheduler.
- **A Reading Passage**, shown like a Batch Text: tap-to-translate, tappable grammar, Lookups logged.
- **Approval.** Normal Content Approval ([ADR 0013](adr/0013-practice-texts-after-a-cleared-level.md)): automatic checks, then the reviewer agent, then supervisor samples. 3 attempts. Batch Texts no longer work this way ([ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md)).
- **Waiting.** The Learner waits up to **20 s**. After that the text appears in Reading when ready.
- **Private.** The Practice Text record (Learner, level, choices, passage ID) lives in `progress`. Other Learners never see it.

### Limits

- **Per Learner:** at most **5** Practice Texts in any rolling 24 h (config). This is counted separately from the Batch Text limit.
- **Budget:** Practice Texts draw on the Learner-triggered budget pool with Batch Texts ([accounts.md](accounts.md#llm-quotas)), never on the pool that Content Approval needs.
- When either limit is reached, the Learner sees "try again tomorrow". Nothing is queued silently.

### Wiring

| Where | Does |
|---|---|
| `reading` | The Learner's Practice Texts and the Generate screen; enqueues `practice.generate` |
| `content-generation` | Handles `practice.generate` |
| `content-approval` | Practice Text checks and rubric |
| core `content-graph` | The `practice.generate` job contract |
| core `progress` | Practice Text records, `isLevelCleared()` and the recorded first clear, the per-Learner Practice Text count |

`practice.generate` follows the [ADR 0008](adr/0008-batch-texts-generated-per-learner.md) exception: a Learner-facing slice enqueues it, and an admin slice handles it.

## Furigana

An app-wide Learner setting, stored in `learner`, used for all Japanese text: Batch Texts, Reading Passages, and Example Sentences in Learn and Reviews.

| Value | Furigana on |
|---|---|
| On | every Word containing kanji |
| Off | nothing |
| **Mixed** (default) | only Words whose JLPT Level is the text's own level, or Unlevelled. Words from lower levels get none. In an Example, the text's level is the Sentence's level |

The Mixed rule reads Word levels, not Learner data ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)), so it is one shared function in core `content-graph`, next to the level reads.
