# Batch Texts are generated per Learner and approved like any other content
- Status: Accepted- Date: 2026-11-05

> **Changed 2026-12-19** by [ADR 0026](0026-batch-text-generation-on-bedrock-mantle.md): Batch Texts are no longer approved. Kimi K2.5 writes, the automatic checks run, DeepSeek V3.2 flags problems, and the Learner sees the text with a Confidence. Each text is a story of its own, so the running story summary goes.

> **Built on 2026-11-30** by [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md): the Batch Text is the main-flow text, opened after every Learn batch, read and never reviewed. Its batch holds Grammar Points only ([ADR 0019](0019-grammar-points-are-the-only-study-item.md)).

After each Learn batch, the Learner reads a short text that uses every Study Item in the batch ([batch-text.md](../batch-text.md)). Batches are unique to each Learner, because the Learning Path shuffles order per Learner (#15), so no text written in advance can cover a batch. We generate one per Learner when the batch is picked, and it goes through the normal #4 Content Approval: automatic checks, then the reviewer agent, then supervisor spot-checks.

This looked like it conflicted with "content reaches Learners only after Content Approval". It doesn't. Under #4, approval of generated content was already done by checks and the reviewer agent, never by a person, so a per-Learner text can be approved in the same way. The cost is waiting time: generation and review run while the Learner does the lesson and quiz.

The passage lives in the Content Graph like any Reading Passage. Which Learner it belongs to, its episode number and the running story summary are Learner data, so they live in `progress`.

## Considered Options

- **Stitch a text from the batch's approved Examples.** It needs no new content, but the Learner has just seen those Sentences in the lesson and quiz, so it adds almost nothing. It was dropped even as a fallback.
- **A lighter "checked but not approved" tier for content only one Learner sees.** It would be faster, but it adds a second trust level to the glossary and to every read path.
- **Pre-generate texts per level.** They can't cover a shuffled batch, and covering every batch combination is impossible.
- **Keep the Batch Text record in `content-graph`.** That would put Learner data into a graph defined as facts that say nothing about any Learner.

## Consequences

- One LLM generation and one reviewer-agent call per batch, plus up to 2 retries. The limit of 5 Batch Texts per Learner in any rolling 24 h ([ADR 0012](0012-open-sign-up-bounded-by-token-quotas.md)) bounds the cost. Learn has no daily limit on New Study Items.
- A Batch Text may be late. The Learner waits up to 20 s, then reads it later from `reading`. A batch whose text fails 3 times has none.
- A job contract can now live in core, so a Learner-facing slice (`learn`) can enqueue work that an admin slice (`content-generation`) handles.
- Generated Sentences pile up in the Content Graph. They are approved content and can become Examples, but only through their own approval.
