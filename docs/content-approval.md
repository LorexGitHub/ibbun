# Content generation and Content Approval

Decided in [#16](https://github.com/LorexGitHub/ibbun/issues/16). Terms follow [CONTEXT.md](../CONTEXT.md). Why the reviewer agent has the final say is in [ADR 0010](adr/0010-reviewer-agent-approves-supervisor-samples.md). The policy comes from [#4](https://github.com/LorexGitHub/ibbun/issues/4): generated content uses the same schema as dataset content, passes automatic checks, is approved by a reviewer agent, and the supervisor spot-checks a sample.

Batch Texts are the exception: they are not approved, and are shown to the Learner with a Confidence instead ([ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md), [batch-text.md](batch-text.md#generation-and-confidence)). Everything below about approval, rejection and sampling covers every other kind.

## Pipeline

```
trigger ─▶ Generation Request ─▶ Generation Run (llm) ─▶ draft
                ▲                                          │
                │  failed check / reviewer reject           ▼
                └──── (up to 3 attempts) ◀──── automatic checks ─▶ reviewer agent ─▶ approve │ reject │ escalate
                                                                                      │
                                                         supervisor samples ◀─────────┘
```

1. A **trigger** creates a Generation Request.
2. `content-generation` runs the generator model and writes the result as a `draft`, with `generated` Provenance pointing at the Generation Run.
3. `content-approval` tokenises the draft with Sudachi, stores the tokens, and runs the [automatic checks](#automatic-checks). A failure never reaches the reviewer. The failures go back to the generator as feedback.
4. The reviewer agent applies the rubric for the content kind and records an [Approval Decision](#approval-decisions).
5. Approved content is live at once. The supervisor sees escalations and [samples](#supervisor-spot-checks).

Every Generation Request gets **3 attempts** (config). Each failed check or reviewer rejection uses one. After the third, the request goes into the Content Approval queue with reason `generation failed`.

## What is generated

| Kind | Target | Needed by |
|---|---|---|
| Example | a Grammar Point | Suspended Grammar Points and top-ups to 5 ([grammar-points.md](grammar-points.md)). Reviewed hanabira Sentences are published by the import, without this queue ([ADR 0028](adr/0028-hanabira-is-published-from-a-reviewed-list.md)); new Sentences are generated only to reach the target |
| Answer data | an Example: alternates, known wrong answers, hint | generated and Tatoeba Examples; optional on hanabira ones ([#18](https://github.com/LorexGitHub/ibbun/issues/18)) |
| Japanese Explanation | a Grammar Point | every Grammar Point (#24) |
| Grammar Point fields and Matcher Rule | a Grammar Point | missing or rejected fields after the seed ([grammar-points.md](grammar-points.md)) |
| Proposal | hanabira↔Tanos merges | the Grammar Point seed |
| Reading Passage | a set of target Grammar Points, and a JLPT Level | Practice Texts, and Batch Texts, which have their own pipeline and no approval ([batch-text.md](batch-text.md#generation-and-confidence)) |

Bulk Word level proposals are still deferred ([jlpt-levels.md](jlpt-levels.md)). When they come, they use this pipeline.

## Generation Requests and Runs

A **Generation Request** is (target record, kind, reason, attempt count, status). It is idempotent per (target, kind): a second trigger for the same pair while one is open does nothing.

| Status | Meaning |
|---|---|
| `open` | waiting for the generator |
| `in review` | a draft exists and is being checked or reviewed |
| `done` | a draft was approved |
| `failed` | 3 attempts used; in the queue as `generation failed` |

Triggers, all automatic unless noted:

- a Grammar Point becomes Suspended;
- a Grammar Point has fewer approved Examples than the target, after the Matcher Rule has run;
- a required field (Japanese Explanation, Grammar Point field) is missing or rejected;
- an Example has no answer data;
- `batch-text.generate` and `practice.generate`;
- a spot-check retires an Example ([below](#supervisor-spot-checks));
- an admin queues one by hand.

A **Generation Run** is one LLM call made for a request. It records the model, the prompt-template version, every input placed in the prompt, the token count and the cost. Generated Provenance points at it, the way imported Provenance points at an Import Run.

### Models

Generator and reviewer are **different models**, both config values: the generator a cheaper one (Sonnet 5.5), the reviewer a stronger one (Opus 5.5). The reviewer sees the draft and its inputs, never the generator's reasoning.

Batch Texts use Kimi K2.5 to write and DeepSeek V3.2 to review, on Amazon Bedrock's Mantle endpoint in eu-north-1 ([ADR 0026](adr/0026-batch-text-generation-on-bedrock-mantle.md)).

### Budget

A daily token budget (config) covers generator and reviewer calls together. It is split into two pools ([accounts.md](accounts.md#llm-quotas), [ADR 0012](adr/0012-open-sign-up-bounded-by-token-quotas.md)): Batch Texts, including their reviews, may use at most **50%**; all other generation and review keep the rest. When a pool is spent, the work it pays for pauses and an alert with reason `budget exhausted`, naming the pool, goes to the queue. A Batch Text that can't be made in time is read later from `reading`, as [batch-text.md](batch-text.md) already allows.

## Automatic checks

Deterministic, run over stored Sudachi tokens before the reviewer sees anything. Each is a pure function in core `content-graph/authoring`. The `content-approval` slice runs Sudachi and stores the tokens first, because only admin slices may call `nlp`.

**Sentences** (generated Examples, and each Sentence of a Reading Passage):

1. Every content token links to a JMdict Word.
2. **Readings.** The generator returns its own kana reading. Where it disagrees with Sudachi, the draft still goes to the reviewer, with both readings shown. Sudachi misreads numbers and counters ([#11](https://github.com/LorexGitHub/ibbun/issues/11)), so a disagreement is not a failure.
3. **Level.** The computed level is at or below the target's JLPT Level.
4. **Unlevelled Words.** None, except at N1, where one is allowed (the target itself may be Unlevelled).
5. **Target.** It appears exactly once and its span resolves.
6. An English translation is present.
7. Not a duplicate or near-duplicate of an existing Sentence.
8. Within the length cap for its level (config).

**Japanese Explanations:** Japanese only (no Latin script), no use of the headword itself, and every Kanji is levelled or jōyō (read from the Kanji facts).

**Matcher Rules:** the rule matches every one of its Grammar Point's own Sentences: its approved demonstrates-link Sentences, not only its Examples ([grammar-points.md](grammar-points.md#matcher-rule)). The check fails closed when there are none. A point with no such Sentences is approved without a rule, and the rule is drafted again once it has Examples ([ADR 0022](adr/0022-grammar-points-made-studyable-level-by-level.md)).

**Reading Passages:** checks 1, 2 and 6–8 per Sentence, every target appears, and the passage's computed level is at or below the requested level. Batch Texts and Practice Texts use their own checks in place of 3 and 4 ([batch-text.md](batch-text.md#automatic-checks)).

## The reviewer agent

### Outcomes

| Outcome | Effect |
|---|---|
| **approve** | the record is `approved` and live at once |
| **reject**, with a reason | the record is `rejected`; the reason goes to the generator as feedback and uses one attempt |
| **escalate** | the record stays `draft` and goes to the supervisor with reason `escalated` |

The reviewer never edits a draft. An edit would be content that nobody reviewed independently.

### Rubrics

Each content kind has its own rubric, kept as a versioned prompt template in the `content-approval` slice. The reviewer returns a structured verdict, pass or fail per criterion, and any fail means reject. For example, an Example is checked for natural Japanese, an accurate translation, the target used in the intended sense, the reading where Sudachi disagreed, a fair blank, and correct, complete answer data.

### What it handles

Every content draft, whatever made it: generated content, Tatoeba Examples, hanabira Sentences, Matcher Rule proposals, merge proposals, `level disagreement`, `stale override`, `orphaned override`, `superseded`, `example redrafted`, and Learner answer flags (`answer flag`, [#18](https://github.com/LorexGitHub/ibbun/issues/18)).

These reasons are operational and always go straight to the supervisor: `breaker tripped`, `budget exhausted`, `generation failed`, and the staleness alarm ([#19](https://github.com/LorexGitHub/ibbun/issues/19)).

### When it escalates

- its own confidence is low;
- two readings are both acceptable (今日 きょう / こんにち);
- any new **Editorial** Level Candidate: a level judgement is the supervisor's call ([jlpt-levels.md](jlpt-levels.md));
- a text fails only because a Word's JLPT Level looks wrong: it escalates the Word instead of rejecting the text ([ADR 0023](adr/0023-text-vocabulary-bounded-by-word-level.md)).

### Units of approval

- An **Example and its answer data** are generated (or, for a Tatoeba Example, completed) and reviewed as one unit, approved or rejected together. A later Learner flag that is accepted adds one accepted answer through its own Approval Decision.
- A **Reading Passage and all its Sentences** are reviewed and approved atomically. A Batch Text is reviewed but not approved ([batch-text.md](batch-text.md#generation-and-confidence)).
- A **Grammar Point's fields, Matcher Rule and proposed links** are reviewed and approved or rejected together. The reviewer judges the point at its draft level, so an approval also approves the point's draft Level Candidates. A rejection leaves them draft, so the redrafted point keeps its level ([jlpt-levels.md](jlpt-levels.md#level-candidates)). Approving the point doesn't wait for its Examples or its Japanese Explanation: each is approved on its own, and the point stays Suspended until one Example is.

## Grammar Points, level by level

Grammar Point content is made studyable one JLPT Level at a time, N5 first, on the local providers of [ADR 0016](adr/0016-local-llm-providers-for-content-generation.md) ([ADR 0022](adr/0022-grammar-points-made-studyable-level-by-level.md)). This is for the points the import could not publish from hanabira's reviewed Sentences, and for the optional Japanese Explanations ([ADR 0028](adr/0028-hanabira-is-published-from-a-reviewed-list.md)). Each level runs every stage before the next level starts:

1. **Merges.** Grammar-fields generation doesn't start on a Tanos point until its merge proposal is decided. An approved merge keeps the hanabira point, adds the Tanos level to it as a List Level Candidate, records the Tanos list in its Provenance and Retires the Tanos point. A Tanos point with no hanabira match stays its own Grammar Point.
2. **Grammar fields** and the Matcher Rule.
3. **Examples**, from the point's own approved Sentences first.
4. **Japanese Explanations.**

## Approval Decisions

Every decision is an append-only **Approval Decision** row: record, outcome (`approved` | `rejected` | `escalated` | `retired`), decider (reviewer agent with model and rubric version, the supervisor, or a derived process), per-criterion verdicts, reason and time. A record's approval state is its latest decision. Nothing about a decision is ever overwritten.

## Supervisor spot-checks

- **Sample.** A random **5%** of the reviewer's approvals in each content kind. Batch Texts have no approvals, so they are not sampled; the supervisor watches their Confidence levels instead.
- **Calibration.** **Every** approval in the first **20** decisions after a rubric, prompt-template or model version changes.
- **Error rate.** The supervisor's verdicts on samples give a running error rate per kind. If more than **10%** of the last **50** sampled items in a kind are rejected, auto-approval for that kind **pauses**: the reviewer's approvals wait for the supervisor until the supervisor resumes the kind.

All four numbers are config.

### When a spot-check rejects live content

- If any Learner has met the record, it is **Retired**; otherwise it is **Rejected**.
- A Retired Example triggers a Generation Request to top up its target. A target left with no approved Example is Suspended, which triggers one as usual.
- Other approvals from the same run are **not** re-reviewed automatically. The supervisor can queue a re-review with a filter: by Generation Run, rubric version or model.
- A rubric or model change never re-reviews old approvals on its own.

## Provenance of generated content

`generated` Provenance holds the model, the prompt-template version, the Generation Run and the inputs: every record or text placed in the prompt. The licence rules of [#19](https://github.com/LorexGitHub/ibbun/issues/19) derive the licence from those inputs; a ShareAlike input in the prompt makes the output ShareAlike. The Approval Decisions say who approved it. Both are kept forever and never shown to Learners.

## Wiring

| Where | Owns |
|---|---|
| core `content-graph/authoring` | `generation_request`, `generation_run` and `approval_decision` tables (additive); the automatic checks; the Content Approval queue entries |
| core `content-graph` | job contracts `content.generate` and `content.review` (name plus Zod payload), next to `batch-text.generate` and `practice.generate` |
| `content-generation` | handles `content.generate`, `batch-text.generate` and `practice.generate`: prompts, calls `llm`, writes drafts and Generation Runs, enqueues `content.review` |
| `content-approval` | handles `content.review`: Sudachi, automatic checks, reviewer agent, Approval Decisions; on reject, enqueues `content.generate` for the next attempt. Also the queue screens, spot-check sampling, error rates, pause and resume, the budget alert. Sampling state is private to the slice |

Generation Requests live in core because triggers come from several places: `applySnapshot()` (Suspended Grammar Points), the Grammar Point seed, `learn` (Batch Texts) and both admin slices. The two new job contracts extend the exception in [ADR 0008](adr/0008-batch-texts-generated-per-learner.md): the two admin slices hand work to each other without importing each other.
