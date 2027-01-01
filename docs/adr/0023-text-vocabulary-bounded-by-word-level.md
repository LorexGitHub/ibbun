# ADR 0023: A text's vocabulary is bounded by Word level, not by what the Learner knows

- Status: Accepted
- Date: 2026-11-30
- Decided in: [How a text keeps its vocabulary at level without Words as Study Items](https://github.com/LorexGitHub/ibbun/issues/325), on [Map: grammar points and whole texts, N5–N1](https://github.com/LorexGitHub/ibbun/issues/319)
- Builds on: [ADR 0019](0019-grammar-points-are-the-only-study-item.md), [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md)

A Batch Text and a Practice Text must stay readable at the Learner's level. Until now the "within reach" check let a Word in if the Learner Knew it or if its JLPT Level was at or below the text's level, and Mixed furigana showed readings only on Words still New. After [ADR 0019](0019-grammar-points-are-the-only-study-item.md) a Word is dictionary data and is never Known, so neither rule has the Learner data it needs. We now bound a text's vocabulary by Word level alone:

- **Words: JLPT Level at or below the text's level.** The text's level is the batch's level (the hardest in the batch, [batch-text.md](../batch-text.md)) or the Practice Text's chosen level. There is no Known exception for Words. An Unlevelled text allows any levelled Word. Proper nouns, numbers and non-content tokens still don't count.
  - **Clarified 2026-12-30:** the words a required Grammar Point is made of (沿って in 〜に沿って) don't count either. The text has to use them.
  - **Amended 2026-12-31 (#602), Batch Texts only:** up to three different Words one or two levels above the text's level are allowed. The strict rule rejected everyday Words (ケーキ and 店員 at N4, 描く at N3), and the rewrite then replaced a right word with a wrong one (絵を書く). Unlevelled Words are still rejected. Mixed furigana shows readings on these harder Words too.
  - **Amended 2026-12-31 (#611), Batch Texts only:** the Theme Words and names of the text's story ([ADR 0031](0031-batch-text-stories-are-built-from-picked-parts.md)) are allowed at any level, Unlevelled too, because 魔王 in a demon king's story can't be replaced. To keep the text readable it has at most five difficult Words: the other harder Words allowed are the smaller of three and five minus the different Theme Words used that are above the text's level or Unlevelled. Names don't count towards the five. Practice Texts keep the strict rule.
  - **Amended 2027-01-01 (#624), Batch Texts only:** the three harder Words become six, and the five difficult Words become eight. From N3, Unlevelled Words count towards the six instead of being refused, because the lists miss common Words (当然). The owner found the texts too easy for their level, and a Learner can tap a Word for its reading and meaning.
  - **Amended 2027-01-01 (#627), Batch Texts only:** six and eight are now targets, not hard limits. A text may go up to three Words over its target. Past that, the writer is asked to come back to the target. A good N1 story was refused for one Word too many (探偵).
- **Grammar Points keep the old rule:** Known to the Learner, or levelled at or below the text's level. They are still Study Items.
- **Kanji have no rule of their own.** A kanji only appears inside a Word, and the Word's level bounds it. The `kanji` and `word` variants of a text's required items go: batch and earlier items are Grammar Points only.
- **Lookups don't count as knowledge.** Opening a gloss or a Grammar Point in a text is logged, but a Lookup is evidence of *not* knowing, so it never widens or narrows what is within reach.
- **Mixed furigana reads Word level, not Mastery.** Mixed shows furigana on a Word with kanji when its JLPT Level is the text's own level or harder (amended 2026-12-31), or Unlevelled. Words from lower levels go bare. On and Off are unchanged. In an Example, the text's level is the Example's Sentence level. The rule needs no Learner data, so it moves out of `progress` into `content-graph`, beside the level reads.
- **Word levels become load-bearing.** A wrongly levelled Word (#302 found ください at N4 and おはよう at N2) now fails texts outright. The fix is an Editorial Level Candidate, the existing correction path ([ADR 0007](0007-jlpt-level-candidates.md)). The reviewer agent may escalate a Word whose level looks wrong instead of rejecting the text.

## Considered Options

- **Infer known Words from known Grammar Points' Examples** (every Word the Learner has met in a passed Example counts as known). It keeps a personal bound, but it is a hidden second Mastery for something ADR 0019 says is never Known, and it makes a text's checks depend on Review history no one can see.
- **Allow one level above, glossed.** Graded readers often stretch a little, but the reviewer agent and checks would need a budget and a gloss contract, and Batch Texts already grow in length and reuse within a level.
- **Count Lookups.** A Learner who looks a Word up three times may have learnt it, or may still not know it. It is a noisy signal for a hard gate.
- **No bound; rely on furigana and glosses.** The simplest, but an N5 text full of N2 words is unreadable however many glosses it has.
- **Mixed furigana on kanji above the text's level** (per-kanji JLPT levels from the Kanji fact table). Finer-grained, but it needs furigana split per character. A Word-level rule uses data every token already carries.

## Consequences

- `checkWithinReach` takes the Known set for Grammar Points only. `TextItem` keeps only `grammar_point`, and `allowedWordTokens` and the kanji path of `checkBatchItemsAppear` go.
- `showsFurigana` takes the Word's level and the text's level instead of Mastery. The Learner setting values (On, Off, Mixed) stay.
- Item 3 of #302 (wrong Word levels) becomes a build issue: audit N5 and N4 Word levels that fail texts and correct them with Editorial Level Candidates.
- Practice Texts follow the same rule at their chosen level (listening.md, now removed, lost its Practice Text section with Listening; the rule lives in [batch-text.md](../batch-text.md)).
