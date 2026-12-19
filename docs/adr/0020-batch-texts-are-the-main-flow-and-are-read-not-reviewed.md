# ADR 0020: The Batch Text is the main-flow text, read and never reviewed

- Status: Accepted
- Date: 2026-11-30
- Decided in: [What a text is in the main flow](https://github.com/LorexGitHub/ibbun/issues/323), on [Map: grammar points and whole texts, N5–N1](https://github.com/LorexGitHub/ibbun/issues/319)
- Changed by: [ADR 0026](0026-batch-text-generation-on-bedrock-mantle.md) (Batch Texts are shown with a Confidence, not approved first), [ADR 0027](0027-batch-text-every-n-learn-batches.md) (a Batch Text comes every N Learn batches)
- Builds on: [ADR 0008](0008-batch-texts-generated-per-learner.md), [ADR 0019](0019-grammar-points-are-the-only-study-item.md)

After [ADR 0019](0019-grammar-points-are-the-only-study-item.md), ibbun teaches grammar: the Learner learns Grammar Points, then meets them in whole texts. The **Batch Text** already does this. It is generated after each Learn batch, uses every Grammar Point in the batch and brings back the weakest earlier ones ([batch-text.md](../batch-text.md)). So the pivot makes it the main-flow text rather than inventing a new concept:

- **A text is read, never reviewed.** Reading one doesn't feed the scheduler and shows no grade. Reviews stay the only thing that changes Mastery. Marking a Grammar Point as Known from a text still counts, as it already does.
- **No new term.** Reading Passage stays the umbrella. The Batch Text is the main-flow text. The Practice Text stays the Learner-requested extra. Its gate is decided in [What clears a level once Kanji are gone](https://github.com/LorexGitHub/ibbun/issues/324).
- **It closes every Learn batch.** After the quiz, Learn opens the Batch Text. It stays skippable and never blocks Reviews. A skipped or late text is **Unread** and waits on Today and in Reading until the Learner finishes it.
- **Reading a text is a session.** Opening a text hides the dock and ends on "Done for now". That marks the text read and offers the next Unread text, or goes back to Today. Reading's list of past episodes stays a library-style screen.
- **Grammar in a text is tappable.** Each Grammar Point the text demonstrates is highlighted: batch items and earlier items in two styles. Tapping one shows its pattern and meaning and links to the Grammar Point. If the Learner hasn't met it yet, it offers Learn now. Opening a Grammar Point this way is a Lookup, as opening a Word's gloss is.
- **Texts are not read aloud.** Sentence Audio has no consumer left, so it goes, along with VOICEVOX, the `listening.synthesise` job and the audio player.

## Considered Options

- **Review the text**: a comprehension question, or a pass/fail that counts as a Review of its Grammar Points. It would make texts feed Mastery, but a generated passage is not a controlled Example. A question would need its own grading and approval path, and a failed question can't say which Grammar Point failed.
- **A new "Text" concept** that merges Batch Text, Practice Text and shared Reading Passages. It is tidier, but the three differ in who triggers them, who sees them and what gates them. One term would need a "kind" that brings all three back.
- **A text on Today instead of after Learn.** It would decouple reading from Learn, but the text exists to use the batch while it is fresh. Today shows Unread texts as well, so nothing is lost.
- **Keep Reading library-style only.** It is simpler, but in the main flow a text is a step with an end. A session shape gives it that end, matching Reviews and Learn in Tide.
- **Read texts aloud with Sentence Audio.** It would keep listening alive inside texts, but listening is out of scope ([ADR 0019](0019-grammar-points-are-the-only-study-item.md)). It also keeps VOICEVOX in the AWS stack (ADR 0015, 0017) for a feature no Learner flow needs. Adding audio back later is additive.

## Consequences

- `progress` records when a Batch Text is read. Unread is derived from that.
- Lookups cover Grammar Points as well as Words.
- **Goes:** Sentence Audio, `listening.synthesise`, `platform/tts` (VOICEVOX) and the audio player; VOICEVOX's voice Attribution; the VOICEVOX Lambda or Fargate service in the AWS plan.
- **Decided elsewhere:** the number on Today's sea ([The one number behind Today's sea](https://github.com/LorexGitHub/ibbun/issues/326)); how a text keeps its vocabulary at level ([How a text keeps its vocabulary at level without Words as Study Items](https://github.com/LorexGitHub/ibbun/issues/325)); how the session looks in Tide ([Reading as the central screen in Tide](https://github.com/LorexGitHub/ibbun/issues/329)).
- **Docs to edit when this is built:** batch-text.md (Reading screen, Flow step 5), listening.md (removed), infrastructure.md and the cost model (no VOICEVOX).
