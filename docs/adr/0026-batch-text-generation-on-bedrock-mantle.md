# ADR 0026: Batch Texts are written by Kimi K2.5, reviewed by DeepSeek V3.2, and shown with a Confidence

- Status: Accepted
- Date: 2026-12-19
- Decided after: a prompt and model lab on Amazon Bedrock, 2026-12-19
- Changed by: [ADR 0027](0027-batch-text-every-n-learn-batches.md) (a Batch Text comes every N Learn batches, in texts of 4–5 points), [ADR 0031](0031-batch-text-stories-are-built-from-picked-parts.md) (the story is built from parts the app picks)
- Changes: [ADR 0008](0008-batch-texts-generated-per-learner.md) and [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md) (Batch Texts are no longer approved before a Learner sees them)
- Supersedes: [ADR 0016](0016-local-llm-providers-for-content-generation.md) where it applies to Batch Texts

## Context

A Batch Text is generated for one Learner after each Learn batch ([batch-text.md](../batch-text.md)). Until now it went through normal Content Approval: automatic checks, then a reviewer agent that approves or rejects, and the Learner saw it only once approved ([ADR 0008](0008-batch-texts-generated-per-learner.md)). The planned models were Claude ones, and locally the providers of [ADR 0016](0016-local-llm-providers-for-content-generation.md).

The AWS stack runs in one Region, eu-north-1 ([ADR 0015](0015-serverless-on-aws.md)). A lab on 2026-12-19 tried prompts and models there. It found which models the project can reach, what each costs per text, and which errors each makes.

## Decision

### Pipeline

Every model call goes to Amazon Bedrock through the OpenAI-compatible **Mantle** endpoint in eu-north-1: `https://bedrock-mantle.eu-north-1.api.aws/v1/chat/completions`, signed with SigV4 for the service `bedrock-mantle`.

For each Batch Text:

1. **Write.** Kimi K2.5 (`moonshotai.kimi-k2.5`) writes the text.
2. **Check.** The deterministic checks run ([batch-text.md](../batch-text.md#automatic-checks)): every batch Grammar Point's Matcher Rule matches, no unlearned grammar is used, and none of the known blind spots appear (for example 泳ぐ forms, 静かにしないで, 〜たことがある with a specific time). On a failure, Kimi writes again with the failures as feedback, at most 2 times.
3. **Review.** DeepSeek V3.2 (`deepseek.v3.2`) reads the text for three things only: wrong conjugations, a Grammar Point used with the wrong meaning, and contradictory or illogical sentences. It flags problems and never rewrites.
4. **Fix.** If the reviewer flags something, Kimi rewrites the text with the flags as feedback. The rewrite must pass the checks of step 2 again.

### Confidence

Every Batch Text carries a **Confidence** that the Learner sees:

| Confidence | Colour | When |
|---|---|---|
| High | green | It passed the checks and the reviewer flagged nothing |
| Medium | amber | The reviewer flagged something, and the fix passed the checks |
| Low | red | The fix failed the checks. The text is still shown |

If a batch Grammar Point is missing from the final text, the batch has no Batch Text.

This replaces approval for Batch Texts. The reviewer no longer approves or rejects a Batch Text, and a Learner sees a text without an Approval Decision. The trust level is shown to the Learner as Confidence.

### Prompt recipe

- **Role:** a teacher who writes graded readers, told that learners copy what they read.
- **Grammar:** 4–5 Grammar Points per text. For each one, the prompt gives its form, the situation it needs (for example "someone ASKS permission for their own action…"), and one example sentence picked at random from a pool of 3–5.
- **Story:** two named characters through one afternoon or evening, told in time order.
- **Plot:** want, then problem, then solution. The problem is what causes any request or rule in the text.
- **Mistakes:** the prompt names kinds of mistakes to avoid, never with corrected sentences. A canned sentence in the prompt gets copied into every text.
- **Genre and setting:** code picks them, not the model.
- **No extra steps:** no self-planning step and no proofreading by the same model.

### Cost

Measured in the lab: about $0.0033 per text for Kimi and $0.0016 for the DeepSeek review, so about **$0.005 per text**. All of N5–N1 is about 187 texts, so about **$1.50 per Learner**.

## Considered Options

- **Claude Haiku 5.5.** The best quality in the tests, but the Bedrock agreement for account 641127253699 is `NOT_AVAILABLE`. Every Claude and GPT model is blocked the same way.
- **The Bedrock runtime (Converse API).** Every quota is 0. Mantle works.
- **Gemma 4 12B and Gemma 3 27B.** 12B writes disconnected, illogical texts. 27B breaks the grammar limit.
- **A cascade**: a small model first, escalating to a bigger one when the checks fail. Regex checks can't see logic errors, so it never escalated.
- **MiniMax M2.5.** It leaks Chinese, writes broken Japanese, and its long thinking output makes it cost more than its price suggests.
- **DeepSeek V3.2 alone.** Cheaper, about $0.0012 per text, but 3 of 10 texts had serious errors, against 2 of 10 for Kimi.
- **Pre-generating shared texts.** Impossible, because batch order is shuffled per Learner.
- **Kimi K3, K3.1 and Grok.** Reachable only through cross-Region inference profiles, which the eu-north-1 rule forbids.
- **Keep reviewer approval.** A rejected text would leave the Learner with nothing to read after the batch. Showing the text with its Confidence keeps the main flow going and tells the Learner how far to trust it.

## Consequences

- `content-approval` no longer approves Batch Texts. It runs the checks and the DeepSeek review, and the Batch Text record stores the Confidence.
- A Batch Text no longer counts toward the reviewer's approvals, so supervisor sampling and the per-kind error rate don't cover it. Its Confidence levels are what the supervisor watches.
- A Batch Text is a story of its own, with two characters and a setting chosen for that text. The running episode summary and the recurring cast per level go.
- `platform/llm` needs a Mantle adapter that signs requests with SigV4.
- Practice Texts keep normal Content Approval until a decision says otherwise.
- Other generated content (Examples, Japanese Explanations, Grammar Point fields) is not covered here. [ADR 0016](0016-local-llm-providers-for-content-generation.md) and [content-approval.md](../content-approval.md) still apply to it.
