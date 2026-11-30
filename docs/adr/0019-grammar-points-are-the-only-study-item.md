# ADR 0019: Grammar Points are the only Study Item; Words and Kanji stay as dictionary data

- Status: Accepted
- Date: 2026-11-30
- Supersedes: [ADR 0005](0005-kanji-reviewed-in-context.md)
- Decided in: [Kanji, Words and Listening Clips after the pivot](https://github.com/LorexGitHub/ibbun/issues/322), on [Map: grammar points and whole texts, N5–N1](https://github.com/LorexGitHub/ibbun/issues/319)

ibbun now teaches JLPT N5–N1 grammar only. A Learner learns Grammar Points and meets them again in whole texts. Kanji, Word and Listening Clip stop being Study Items. But Grammar Points and texts still lean on Word and Kanji data ([research for #320](https://github.com/LorexGitHub/ibbun/blob/research/kanji-word-listening-deps/docs/research/kanji-word-listening-deps.md)). Content Approval links every Sentence token to a JMdict Word and levels Sentences and texts from Word levels. Reading shows Word glosses. The Japanese Explanation check reads each Kanji's grade and level. So the pivot removes the *study* of Kanji and Words, not their data:

- **Grammar Point is the only Study Item type.** The type stays a closed list of one, so a later type is an addition rather than a redesign.
- **Words become dictionary data.** The `word` table gets its own key in place of the `study_item` foreign key; Word IDs stay the same ([ADR 0004](0004-owned-sub-entry-ids-and-derived-links-as-cache.md)). JMdict, yomitan JLPT vocab, editorial Word levels, Tatoeba and the `sentence uses word` and `superseded by` links stay. A Word is never Learned, Reviewed or Known; Reading shows its gloss with no "Learn it now".
- **Kanji become a slim fact table:** the character, its jōyō grade and its JLPT Level, from KANJIDIC2 and the Tanos Kanji list. Nothing else of a Kanji is kept.
- **Listening goes entirely:** Listening Clips, free listening practice, listening Practice Text dialogues and Exam Mode. Practice Texts are Reading Passages only.
- **A Lookup is not a Review.** Opening a Word's gloss in a text is logged as Learner data, not as a `lookup` Review on the Word.
- **Track goes.** With one type per level, a Track is just a level. A Learner picks **Active Levels** (N5–N1 or Unlevelled), and Learn offers each level's Grammar Points in that level's strict order.
- **Removed data is deleted, not Retired.** "Retired, never deleted" exists so that past Reviews keep their meaning for Learners. No Learner outside the team has studied in ibbun ([licensing.md](../licensing.md) blocks any public release), so Kanji, Word and Listening Clip Reviews, Kanji and Word Examples and Listening Clips are deleted in one migration. Saved Track keys such as `N5:kanji` are rewritten: `N5:grammar_point` becomes the Active Level `N5`, the rest are dropped, and a Learner left with none gets N5.

## Considered Options

- **Delete Words and Kanji with their study.** It is the smallest model, but every Grammar Point Example and every text would lose the word-link, level and unlevelled checks, and Reading would lose its glosses. Those checks are what keep generated text at a Learner's level.
- **Keep Words and Kanji as Study Items, but hide them.** No schema change, but every slice keeps its per-type branches and every reader has to know that two of three types are never offered.
- **Retire the removed Study Items** instead of deleting them. That is right once real Learners have history. Today it would keep three dead types in every union and query only to protect team test data.
- **Keep Track as one Track per level.** It keeps the code's word, but a term that names "one type at one level" no longer describes anything when there is one type.
- **Keep listening dialogues as Practice Texts.** They are texts, but they are the only remaining consumer of Sentence Audio, VOICEVOX and the audio player, all for practice outside the main flow. Whether texts get audio again is part of [What a text is in the main flow](https://github.com/LorexGitHub/ibbun/issues/323).

## Consequences

- **Goes:** the `listening` slice; `learn/listening` and `reviews/listening`; the Kanji and Word branches of `learn`, `reviews`, `cram`, `placement`, `dashboard` and `browse` (Browse has no Word or Kanji pages); the `kanjivg`, `unidic-pitch`, `ja-wiktionary` and `examples` import sources; the `clip-selection` and `dialogue` generation kinds and the Word-sense branches of `example-sentence` and `explanation`; the sense-alignment proposals; the `dialogue` rubric, the Kanji level-disagreement refresh rubric and the `listening-clip`/`dialogue` sample kinds; the `word contains kanji` and `clip voices sentence` links; the `import.kanjivg` job; Exam Mode and slow-audio preferences.
- **Stays, re-pointed:** token→Word linking and checks 1, 3 and 4; Sentence and text levels from Word levels; Reading glosses read from `sentence uses word` without needing a visible Study Item; `kanjiFacts` for the Japanese Explanation check; KANJIDIC2's and JMdict's Attribution (KanjiVG's goes).
- **Sentence Audio has no consumer left.** `listening.synthesise`, VOICEVOX and the audio player go too, unless [What a text is in the main flow](https://github.com/LorexGitHub/ibbun/issues/323) decides texts are read aloud. That also changes the AWS stack (ADR 0015, 0017).
- **Decided elsewhere:** Cleared Level is defined on Kanji today and gates Practice Texts ([What clears a level once Kanji are gone](https://github.com/LorexGitHub/ibbun/issues/324)). The "within reach" check and Mixed furigana use Known Words, and Words can no longer be Known ([How a text keeps its vocabulary at level without Words as Study Items](https://github.com/LorexGitHub/ibbun/issues/325)).
- **ADRs to edit when this is built:** 0004 (the two derived links go), 0007 (Kanji Level Candidates stay only as facts), 0009 (Tracks become Active Levels; no dependencies are pulled in), 0010 (volumes), 0013 (listening dialogues go), 0016.
