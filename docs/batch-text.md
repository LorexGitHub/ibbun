# Batch Texts

Decided in [#31](https://github.com/LorexGitHub/ibbun/issues/31). Terms follow [CONTEXT.md](../CONTEXT.md). Why each Learner gets their own generated text is in [ADR 0008](adr/0008-batch-texts-generated-per-learner.md), and why it is the main-flow text, read and never reviewed, is in [ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md). How a text is written, reviewed and given a Confidence is in [ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md). Why a Batch Text comes every N Learn batches, in texts of 4–5 Grammar Points, is in [ADR 0027](adr/0027-batch-text-every-n-learn-batches.md). The JLPT passage formats are summarised in [research/jlpt-reading-formats.md](research/jlpt-reading-formats.md).

After every N Learn batches, the Learner reads short texts that together use every Grammar Point of those batches, so they meet new grammar in context and not in isolation. The main flow is learn, then read. The aim is for Learners to read as much as possible and enjoy it.

Batches are unique to each Learner, because order is shuffled per Learner ([learning-path.md](learning-path.md)). So the texts are generated for each Learner when they complete the Nth batch.

## When a Batch Text comes

- **Trigger:** the Nth completed Learn batch since the Learner's last trigger. A batch is completed when its quiz passes. A Learn now batch counts like any other. The count lives in `progress` (`learn_batches`), and starts at 0 for a Learner who studied before it existed.
- **N** is the Learner preference `batchTextEvery`: **3** (default) or **5** ([accounts.md](accounts.md#learner-preferences)). A change applies to the count already running: a Learner already at or past the new N triggers on the next completed batch.
- A batch that does not trigger ends on Today, with no text.
- **The text set** covers every Grammar Point of the N batches. One trigger makes one or more Batch Texts.

### Splitting the points into texts

More than 5 Grammar Points in one text makes forced, error-prone sentences ([ADR 0027](adr/0027-batch-text-every-n-learn-batches.md)). With `T` points in the set:

1. **Count.** There are `k = ceil(T / 5)` texts, and the points are shared out as evenly as possible, so every text has 4 or 5 points. Only when `T` has no 4–5 split (fewer than 4, or 6, 7 or 11) does a text have fewer: 3, or `T`.
2. **Keep a batch together.** The points are taken batch by batch, in the order the Learner learned them, and cut where a text is full. A batch is split only where a cut falls inside it.
3. **Fit one Place.** A situation tag is the situation a Grammar Point needs, as given to the prompt ([Prompt recipe](#prompt-recipe)), and each tag fits a set of Places (config). Where several groupings keep batches together equally well, take the one in which each text's tags fit one Place best. A split batch gives up the points that fit the other text's Place best.

Step 3 is not built yet: the situation tags live in `content-generation`, which `learn` can't import, so ties are cut with the longer texts first.

The grouping is one pure function, `groupBatchTextPoints(batches)`, in core `content-graph` next to the job contract, because `learn` calls it and can't import a slice. It returns each text's Grammar Point IDs in reading order. Its tests check the sizes for `T` from 1 to 25, and that no Grammar Point is dropped or repeated.

Each text has its own level: the hardest level among **its** Grammar Points, with Unlevelled counting as the hardest.

## Generation and Confidence

A Batch Text is not approved before the Learner sees it ([ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md)). It is written, checked and reviewed, and shown with a **Confidence**. Every model call goes to Amazon Bedrock through the Mantle endpoint in eu-north-1.

1. **Write.** Kimi K2.5 (`moonshotai.kimi-k2.5`) writes each text from the [prompt recipe](#prompt-recipe).
2. **Check.** The [automatic checks](#automatic-checks) run. On a failure, Kimi writes again with the failures as feedback, at most **2** times (config).
3. **Review.** DeepSeek V3.2 (`deepseek.v3.2`) reads the text for wrong conjugations, a Grammar Point used with the wrong meaning, and contradictory or illogical sentences. It only flags problems and never rewrites.
4. **Fix.** If the reviewer flags something, Kimi rewrites the text with the flags as feedback, and the rewrite must pass the automatic checks again.

| Confidence | Colour | When |
|---|---|---|
| High | green | It passed the checks and the reviewer flagged nothing |
| Medium | amber | The reviewer flagged something, and the fix passed the checks |
| Low | red | The fix failed the checks. The text is still shown |

If a Grammar Point of the text is missing from the final text, that text is not shown.

A text costs about $0.005 ($0.0033 for Kimi, $0.0016 for the review), so about $1.50 per Learner for all of N5–N1.

## Storage

| What | Where | Notes |
|---|---|---|
| The passage, its Sentences and their links | `content-graph`, as a Reading Passage | Shared content, never deleted. Its Sentences can become Examples elsewhere, but only through their own approval |
| The **Batch Text** record: Learner, JLPT Level (or Unlevelled), the text's Grammar Point IDs, the trigger it belongs to, the passage ID, its Confidence, and when it was read | `progress` | Learner data, so it stays out of the Content Graph. Additive change; `progress` → `content-graph` IDs is already allowed. A text with no read time is Unread |
| Completed Learn batches: Learner, the points quizzed, time, and when they triggered | `progress` | Learner data. A batch with no trigger time counts toward the next set |
| Lookups: Learner, text, the Word or Grammar Point opened, time | `progress` | Learner data, not Reviews |
| Comprehension Marks: Learner, text, Grammar Point, ✓ or ✗, time | `progress` | Learner data, not Reviews |

A Batch Text is not offered to other Learners.

## Flow

1. The Learner passes the quiz of a Learn batch. If it is not the Nth since the last trigger, the flow ends on Today.
2. On the Nth, `learn` splits the points of the N batches into texts ([above](#splitting-the-points-into-texts)). The quota counts texts, not triggers: at most **5** Batch Texts in any rolling 24 h (config, [accounts.md](accounts.md#llm-quotas)). `learn` enqueues one `batch-text.generate` per text, in reading order, with the Learner ID, level and the text's Grammar Point IDs, until the quota is used. Texts left over have no Batch Text and nothing is enqueued for them. The job name and its Zod payload schema live in core `content-graph` (see [Wiring](#wiring)).
3. `content-generation` handles each job. It picks the earlier items, target length, passage type and setting, calls `llm`, and writes the Reading Passage through `content-graph/authoring` and the Batch Text record through `progress`.
4. `content-approval` runs the automatic checks and the reviewer, and the text gets its Confidence ([above](#generation-and-confidence)).
5. If no text with every Grammar Point of its set comes out, that text is missing. The failure is logged to the Content Approval queue so the supervisor can see the failure rate.
6. When the quiz ends, `learn` waits up to **20 s** (config) for the first text and opens it. If it isn't ready, the screen says the text is still being prepared. The other texts are not waited for. Every text not yet read is Unread, and waits on Today and in Reading, in reading order.

No text is stitched together from the Examples of the batches: the Learner has just seen those Sentences.

## Wiring

`learn` is Learner-facing and can't import `llm`, so it can't own the handler. This is the one exception to "the slice that enqueues a job owns its handler" ([architecture.md](architecture.md#dependency-rules)): a job contract may live in core, so one slice enqueues and another handles.

| Slice | Does |
|---|---|
| `learn` | Counts completed batches, splits the points into texts, enqueues the jobs, opens the first text of the set at the end of Learn |
| `content-generation` | Handles the job: generation and retries |
| `content-approval` | Automatic checks, the DeepSeek review, Confidence, failure log |
| `reading` | The reading session, Unread texts first, then the Learner's past Batch Texts per level, for rereading |
| `dashboard` | Shows Unread texts on Today |

## Automatic checks

Over Sudachi tokens:

- **Every point of the text appears:** each of the text's Grammar Points' [Matcher Rule](grammar-points.md) matches.
- **Everything else is within reach** ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)):
  - Every Word has a JLPT Level at or below the text's level. Knowing a Word doesn't count: Words are never Known.
  - The target is at most six different Words one or two levels above the text's level (描く in an N5 text). Up to three more are let through. Past that, the hardest go back to the writer until six are left. From N3, an Unlevelled Word counts as one of the six, and as the hardest. At N5 and N4 it always goes back.
  - The Theme Words and names of the text's story are allowed, whatever their level. The target is at most eight difficult Words in total, again with up to three more let through: each different Theme Word it uses that is above the text's level or Unlevelled leaves less room for the others, so five leave a target of three and two still leave six.
  - The words a batch or earlier Grammar Point is made of are allowed, whatever their level: 沿って in 〜に沿って. A word its Matcher Rule takes only by part of speech, or skips in a gap, is still judged.
  - Every other Grammar Point is Known to the Learner, or levelled at or below the text's level.
  - For an Unlevelled text, any levelled Word, six Unlevelled ones, and any Known or levelled Grammar Point, is allowed. Proper nouns and numbers don't count.
  - Kanji have no rule of their own: the Word they sit in bounds them.
- **Earlier items:** at least half of the earlier items given to the generator appear.
- **Length:** within the target range.
- **Known blind spots:** forms the writer often gets wrong, such as 泳ぐ forms, 静かにしないで, and 〜たことがある with a specific time. The list is config.

A Grammar Point of the text that the Learner skipped in Learn ("I know this", a `manual` Known) is not required. It is treated like any other Known Grammar Point.

The reviewer checks only what the automatic checks can't see: conjugations, each Grammar Point's meaning, and the logic of the text ([above](#generation-and-confidence)). It is told the story's World, so what is normal there (a talking cat) is not a logic problem, but a contradiction still is. A text with no story is judged as everyday life.

## Style

The generator uses the JLPT reading section's own passage types for the text's level and rotates through them, so texts don't feel the same:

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
- **Grammar:** 4–5 Grammar Points per text, from the [split](#splitting-the-points-into-texts). For each, the prompt gives its form, the situation it needs (for example "someone ASKS permission for their own action…"), and one example sentence picked at random from a pool of 3–5.
- **Story parts:** code picks a World, a Place, a Plot Shape and two of Mood, Object and Ending; the model invents the rest ([ADR 0031](adr/0031-batch-text-stories-are-built-from-picked-parts.md)). The picked parts are saved as `story` on the text's record. A rewrite takes them from there and never picks again.
- **Idea:** the writer invents one idea for each text. Something must change because of it, and the ending must pay it off. The prompt gives no ready-made idea and no example, because the writer copies examples.
- **World:** in about half of the fiction texts the main event must happen because of the World, and the writer decides how. In the others the World may stay in the background.
- **Language:** the prompt asks for the vocabulary of the level and not only the easiest words, and from N3 for the usual kanji throughout.
- **Characters:** two characters and one day at N5. Other levels have one to three characters and any time span.
- **Mistakes:** the prompt names kinds of mistakes, never with corrected sentences. A canned sentence in the prompt gets copied into every text.
- **Genre:** code picks it, not the model. Of the Genres the World lists, it takes the one this Learner had longest ago.
- No self-planning step and no proofreading by the same model.

## Length

Length grows a little as the Learner works through a level, and is the same at every level.

- **Progress** in a level is the share of its Grammar Points this Learner has met in Learn, from 0 to 1.
- The **target length** moves in a straight line from 250 characters at 0 to 350 at 1. Unlevelled uses the number of Unlevelled Grammar Points met, and reaches 350 at 800.
- The allowed range is 200 to 500 characters. Anything else goes back to the writer.

### Earlier items

Besides its own points, the text brings back **earlier items**: Grammar Points of the same level the Learner met in earlier triggers. The other texts of the same trigger are not earlier items.

- At most 2 earlier items per text (config). More would force the grammar into the story.
- The weakest come first: Relearning, then Learning, then Young with the lowest stability, then the rest.

## Reading screen

Reading a text is a session ([ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md)).

- It opens at the end of Learn, after the quiz. It is **skippable** and never blocks Reviews: the batch already went into Reviews when the quiz passed. A skipped or late text is **Unread**.
- While a text is open the rail is hidden. The session ends on **Done**, which marks the text read and offers the next Unread text, or goes back to Today.
- A text is read, never reviewed. It has no graded question, doesn't feed the scheduler and shows no grade. Marking a Grammar Point as Known from a text still counts.
- The text's **Confidence** is shown: green, amber or red.
- Each Grammar Point the text demonstrates is highlighted: the text's own points with a tinted fill, earlier items with a dotted underline.
- Hovering a highlighted Grammar Point lets the Learner set a **Comprehension Mark**, ✓ or ✗, to say whether they understood it. It is Learner data in `progress`, not a Review.
- Tapping a Grammar Point shows its pattern, meaning and formation, with a link to the Grammar Point. If the Learner hasn't met it yet, it offers **Learn now**.
- Hovering or tapping a Word with kanji shows its reading and meaning. A Word is dictionary data, so there is no Learn now.
- Each hover or tap on a Word or Grammar Point is a **Lookup**, logged as Learner data in `progress`. It is not a Review, and it never changes what is within reach ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)).
- There are no Sentence translations and no legend: the highlights explain themselves.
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
- **A Reading Passage**, shown like a Batch Text: tappable grammar, Lookups logged.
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
| **Mixed** (default) | only Words whose JLPT Level is the text's own level or harder, or Unlevelled. Words from lower levels get none. In an Example, the text's level is the Sentence's level |

The Mixed rule reads Word levels, not Learner data ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)), so it is one shared function in core `content-graph`, next to the level reads.
