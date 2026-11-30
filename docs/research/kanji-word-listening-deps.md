# What depends on Kanji, Words and Listening Clips being Study Items

Researched 2026-11-30 for issue #320 (map #319). Every claim was read in the code on `main` at `8196a63`. Each claim names the file it comes from. "Depth" is one of:

- **filter**: a type check or a list entry to drop.
- **variant**: a union member, enum value or per-type table entry to remove, plus its branch.
- **folder**: a whole folder or file that exists only for Kanji, Words or Listening Clips.
- **keep**: something Grammar Points or texts need. It must survive in some form.

## Summary

- **The type list is closed in four places.** These are `STUDY_ITEM_TYPES` (`core/content-graph/src/schema.ts:9`), the SQL `CHECK` on `study_item.type` (`core/content-graph/db/migrations/20261105190000_content_graph.sql:29`), `TRACK_TYPES` (`core/learning-path/src/track.ts:5`) and `SAMPLE_KINDS` (`slices/content-approval/sampling/types.ts:4`). Almost every slice also restates `["kanji","word","grammar_point"]` in its own contract.
- **Listening Clips can go cleanly.** Each lives in its own folder (`slices/learn/listening`, `slices/reviews/listening`, `slices/listening/{server,web}`, `content-generation/kinds/{clip-selection,dialogue}`), plus one variant per per-type table in core. `clip-selection` is never called outside its tests.
- **Words can't simply go. Grammar Points and texts lean on Word rows.** Four dependencies hold them:
  1. Content Approval links every Sudachi token to a JMdict Word (`slices/content-approval/src/checks.ts:52-63`). Checks 1 (word-link), 3 (level) and 4 (unlevelled) run on those links, for Grammar Point Examples and every text.
  2. Sentence, Reading Passage and dialogue levels are computed from Word levels (`core/content-graph/src/levels/levels.ts:33-37`).
  3. The Reading lookups and word list read `sentence_uses_word` and only show Words that are visible `study_item` rows (`core/content-graph/src/read.ts`, `readingPassageOf`).
  4. The Batch Text and Practice Text "within reach" check counts a Word as reachable if it is Known (`core/content-graph/src/authoring/checks/learner.ts:16-17`).
  The `word` table's key is `study_item_id`, an FK to `study_item`, so a Word is structurally a Study Item today.
- **Kanji are mostly separable, but two things still need Kanji data.** Cleared Level is defined on Kanji alone (`core/progress/src/cleared-level.ts`). It gates every Practice Text in `reading` and `listening`. The Japanese Explanation check needs each Kanji's level and jōyō grade (`checks.ts:124-134`, `core/content-graph/src/authoring/checks/explanation.ts`), and Grammar Point explanations go through it.
- **`Word contains Kanji` feeds only Kanji/Word ordering, never Grammar Points.** Grammar Points have no `dependsOn`. Their only path fact is `demonstrates` (`read.ts`, `PATH_FACTS`), so the link can go with Kanji and Word study.
- **Sentence Audio has no live consumer outside Listening.** The docs say it plays in Learn, Reviews and Reading (`docs/listening.md:9`), but only Listening Clip players and the listening Practice Text dialogue render `<audio>`. No production code enqueues `listening.synthesise`; only the handler exists. Sudachi tokens are independent of Words, and Sentence Audio is built from tokens, not Words (`kinds/synthesise/index.ts:27`).
- **Stored data will break parsers.** `learner_path.active_tracks` holds keys like `N5:kanji`, and `parseTrackKey` throws on an unknown type (`core/learning-path/src/learning-path-postgres.ts:9`). The Review log holds Kanji, Word and Clip Reviews, including `lookup` Reviews on Word IDs. Mixed furigana uses Word Mastery (`core/progress/src/furigana.ts`).

---

## Core modules

### `core/content-graph`

| Where | What depends | Depth |
|---|---|---|
| `src/schema.ts:9` `STUDY_ITEM_TYPES` | four types | variant |
| `db/migrations/…_content_graph.sql:29` | `CHECK (type IN ('kanji','word','grammar_point','listening_clip'))`; `kanji`, `word`, `listening_clip` tables FK to `study_item` | variant (new migration) |
| `src/schema.ts` tables `kanji`, `listeningClip`, `clipVoicesSentence` | Kanji and Clip storage | folder-equivalent (tables) |
| `src/schema.ts` tables `word`, `wordForm`, `wordReading`, `wordSense`, `sentenceUsesWord`, `wordSupersededBy` | JMdict storage, keyed by `study_item_id` | **keep** (Grammar Point checks, Reading glosses), decouple from `study_item` |
| `src/schema.ts` `wordContainsKanji` | Word→Kanji link | variant; only Kanji/Word ordering and Browse use it |
| `src/schema.ts` `japaneseExplanation.wordSenseId` | Word sense explanations | variant (column), keep `grammarPointId` |
| `src/schema.ts` `example.targetSenseId` | target Word sense of an Example (Kanji/Word) | filter |
| `src/read.ts` `Kanji`, `Word`, `ListeningClip`, `StudyItem` union, `BrowsableType`, `StudyItemLink` (`contains_kanji`, `contained_in_word`, `voices`) | read types | variant |
| `src/read.ts` `BUILD`, `SUMMARY`, `linksOf`, `RECORDS`, `SEARCH_TEXTS`, `PATH_FACTS`, `pathItemOf` (Clip never Suspended) | per-type tables | variant |
| `src/read.ts` `listeningClips()`, `successorOf()`, `firstFormKanji`, `clipDependencies`, `pathItems()` (Words kept only when levelled or heard in a Clip) | Clip and Word path reads | variant / filter |
| `src/read.ts` `readingPassageOf` → `words` from `sentenceUsesWord` filtered by `ctx.items.has(wordId)` | **Reading lookups need Words as visible Study Items** | **keep**, re-point |
| `src/read.ts` `headword()` | Word display | keep for Reading lookups |
| `src/postgres.ts:89-115` `PATH_SENTENCES`, `HEARD_SENTENCES`, `PATH_WORDS`, path load | Clip and Word path queries | variant |
| `src/postgres.ts:133-189` `loadItems`, page and passage loaders | load `kanji`, `word*`, `listeningClip` | variant; passage loader keeps Word rows |
| search view `search_text` (migration, `FROM kanji …`) | Kanji/Word search | variant (migration) |
| `src/levels/levels.ts:27` `derivedLevel` (jōyō Kanji → N1) | Kanji only | variant |
| `src/levels/levels.ts:33-37,181` `computedLevel`, `levelOfSentences` from `sentenceUsesWord` | **Sentence and passage levels come from Word levels** | **keep** |
| `src/levels/levels.ts:85-123` levelling of `listening_clip` containers | Clip levels | variant |
| `src/authoring/authoring.ts:23` `DERIVED_LINK_TABLES` | `wordContainsKanji`, `clipVoicesSentence` | variant; keep `sentenceUsesWord`, `wordSupersededBy` |
| `src/authoring/authoring.ts:117-127` `checkSuspension` | any Study Item; generic | keep |
| `src/authoring/schema.ts` `QUEUE_REASONS` `superseded`, `unmatched sense`, `sense alignment` | JMdict refresh | keep while JMdict is imported |
| `src/authoring/checks/types.ts`, `sentence.ts` check 1 `word-link`, 3 `level`, 4 `unlevelled`, `ExampleTarget` `word` | checks over token→Word links | **keep** checks 1, 3, 4; drop the `word` target variant |
| `src/authoring/checks/learner.ts` `TextItem` `word`/`kanji`, `allowedWordTokens`, `reachable` via `known` | Batch/Practice Text checks | variant; **"within reach" uses Known Words** |
| `src/authoring/checks/explanation.ts` `KanjiFacts` | **Grammar Point explanations need Kanji level and jōyō** | **keep** (Kanji data, not Study Item) |
| `src/authoring/snapshot/datasets.ts` `kanjidic`, `kanjivg` create `studyItem` rows of type `kanji` | Kanji import rules | variant |
| `src/authoring/snapshot/jmdict.ts`, `links.ts`, `datasets.ts` `yomitan`, `unidic` | Word import, Tatoeba `jpn_indices` links, Word Level Candidates, pitch | keep if Words stay as data |
| `src/licensing.ts:111,114` KANJIDIC2, KanjiVG sources | Credits | variant (depends on #319's licensing ticket) |
| `src/jobs/index.ts` `BatchTextGenerate.itemIds`, `PracticeGenerate.kind`, `ListeningSynthesise` | job contracts | see [Job contracts](#job-contracts) |
| `src/fixture/n5.ts`, `src/tests/fixture.ts` | N5 fixture of 10 Kanji, 10 Words and Grammar Points | variant (fixture data) |

### `core/learning-path`

| Where | What | Depth |
|---|---|---|
| `src/track.ts:5` `TRACK_TYPES`, `TRACKS` (24), `DEFAULT_ACTIVE_TRACKS` (the four N5 Tracks) | Track per type | variant |
| `src/strategy.ts` `Bands`, `wordKey`, `kanjiKey`, `keyOf` `listening_clip`, `puller` over `dependsOn` | Word/Kanji sort keys and pulled-in dependencies | variant; with one type, `dependsOn` and pulling are unused |
| `src/config.ts` `LEARNING_PATH_KANJI_FREQUENCY_BAND`, `LEARNING_PATH_WORD_NF_TAGS_PER_BAND` | env config | variant |
| `db/migrations/…_learning_path.sql` `active_tracks` stores `"N4:kanji"` | **stored data**: `parseTrackKey` throws on removed types (`learning-path-postgres.ts:9`) | data migration |

Grammar Points rely on nothing Kanji- or Word-specific here. Their sort key is `demonstrates`, which counts other same-level Grammar Points (`strategy.ts`, `keyOf`).

### `core/progress`

| Where | What | Depth |
|---|---|---|
| `src/cleared-level.ts` `isLevelCleared(levelKanjiIds, knownIds)` | **Cleared Level = every levelled Kanji Known** | **keep and redefine** (gates Practice Texts) |
| `src/furigana.ts` `showsFurigana` Mixed = Word still New | **furigana in texts uses Word Mastery** | redefine |
| `src/review.ts` `ListeningDetail`, `ReviewDetail.listening` | Listening Review fields | variant |
| Review log rows on Kanji/Word/Clip IDs, `lookup` Reviews on Word IDs | stored data | data decision (own ticket) |
| `src/texts.ts` `NewPracticeText.form` `passage`/`dialogue` | Practice Text dialogues are Reading Passages, not Clips | keep |

### `core/learner`

| Where | What | Depth |
|---|---|---|
| `src/preferences.ts` `examMode`, `slowAudio` | Listening only (Clips plus listening Practice Text dialogues) | variant if listening dialogues go, else keep |
| `src/preferences.ts` `furigana` | doc says "Words still New" | keep, reword |

## Platform modules

| Module | What | Depth |
|---|---|---|
| `platform/ui/src/attribution.tsx:11-13` | the footer names JMdict, KANJIDIC2, KRADFILE | edit, depends on which datasets stay |
| `platform/ui/src/audio.tsx` `AudioPlayer` | used only by Listening Clip players and the listening Practice Text card | keep if dialogues stay |
| `platform/ui/src/layout.tsx` `kanji` prop | the screen's background glyph, not the Study Item | none |
| `platform/nlp` (Sudachi) | token types only, no Word knowledge | **keep** (Matcher Rules, checks, Sentence Audio kana) |
| `platform/tts` (VOICEVOX) | Sentence Audio and Clip audio | keep or drop with Sentence Audio (open in #319) |
| `platform/shared` | `StudyItemId` only | none |

## Slices

| Slice | What depends | Depth |
|---|---|---|
| `learn` | `contract.ts` `Track`, `Lesson.type`, `QuizPrompt.type`, `Facet` `reading`/`meaning` (Kanji), `Batch.items` `clip` union, `LookupRequest.wordId`, `Run.wordId`/`highlight` | variant |
| `learn` | `server/lesson.ts` `kanjiFacts`, `wordFacts`; `server/prompt.ts` `TAUGHT`, `meaning(kanji)`, `highlight` mode; `server/teach.ts` `wordsOf` (Kanji→Word senses) | variant |
| `learn` | `server/learn-api.ts:44-55,86,115-134` Clip teacher, keeping `listening_clip` Tracks, `/lookups` (Word), `/clip/answer` | variant |
| `learn` | `server/reading.ts` Batch Text runs, Word highlight and furigana from Word Mastery, `lookupView(word)` | **keep** (texts), rework highlight and furigana |
| `learn` | `listening/` (contract, server, web) | **folder** |
| `learn` | `web/source.ts`, `batch-view.ts` (Kanji taught inside Examples), `Session.tsx` clip branch, `QuestionCard.tsx` Kanji facet label, `register.ts` blurb | variant |
| `reviews` | `contract.ts` type and Facet; `server/prompt.ts` `REVIEWABLE`, Kanji meaning facet; `server/prompts.ts` `wordsOf` | variant |
| `reviews` | `listening/` (scheduled Clip Reviews, dictation diff); `server/index.ts` `withListening`; `web/ReviewsScreen.tsx` `listening` phase; `web/ending.ts` Listening door | **folder** plus variant |
| `reviews` | `flags/contract.ts` excludes Kanji meanings | filter |
| `cram` | `contract.ts` `CramType`; `server/question.ts` Kanji meaning and highlight; `web/Picker.tsx` type tabs | variant |
| `placement` | `contract.ts`, `server/routes.ts` `TYPES`; `web/PlacementView.tsx`, `PlacementScreen.tsx` (opens on Kanji) | variant |
| `dashboard` | `contract.ts` `Due.kanji/word`, `LevelPage.kanji/word/clips`; `server/level.ts`, `today.ts`; `web/doors.ts`, `today.tsx` "11 kanji, 5 words" | variant |
| `browse` | `contract.ts` `BrowseType`, `Detail` Kanji/Word, related headings; `server/page.ts`; `web/ItemView.tsx`, `BrowseView.tsx`, `screens.tsx` (opens on Kanji); `register.ts` blurb | variant |
| `reading` | `server/text.ts`, `server/reading-api.ts` lookups on Word (`lookup` Review), `web/TextReader.tsx` word list | **keep** (Word glosses in texts), not a Study Item any more |
| `reading` | `practice/server/practice-api.ts:41-45` Cleared Level from Kanji `pathItems` | **keep**, redefine Cleared Level |
| `listening` | `server/`, `web/` free Clip practice; `contract.ts` | **folder** |
| `listening` | `practice/` Practice Text dialogues (Reading Passages with Sentence Audio); `practice.ts:53-56` Cleared Level from Kanji; it imports `../../server/clip.ts` and `../../web/ClipCard.tsx` | **keep or decide**: a text, but tied to the Clip folder |
| `listening` | `coverage/` (committed Istanbul HTML) | folder (stray artifact) |
| `account` | `web/sample.ts`, `try.tsx` sign-up sample asks a Word's meaning (水); `web/preferences.tsx` exam mode, slow audio, "Words still New" | variant / copy |
| `credits` | `web/notices.ts` "vocabulary, kanji or grammar lists" | copy |
| `content-generation` | see [Generation kinds](#content-generation-kinds) | |
| `content-approval` | see [Approval rubrics and checks](#content-approval-rubrics-and-checks) | |
| `import` | see [Import sources](#import-sources) | |

## Import sources

All live in `slices/import/sources/` and are scheduled in `slices/import/server/jobs.ts:32-50`.

| Source | Feeds | Depth |
|---|---|---|
| `kanjidic2` (KANJIDIC2, KRADFILE) | Kanji Study Items; grade feeds the jōyō rule and the explanation check | folder, but **the explanation check needs grade and level** (keep a slim Kanji table or drop the check) |
| `kanjivg` | Kanji strokes | folder |
| `tanos-kanji` | Kanji List Level Candidates; feeds Cleared Level | folder (once Cleared Level is redefined) |
| `jmdict` | Words, forms, readings, senses | **keep** (token→Word links, levels, Reading glosses) |
| `yomitan-jlpt-vocab` | Word List Level Candidates | **keep** (Sentence and text levels) |
| `editorial-levels` | Editorial Word levels (#302) | keep with Word levels |
| `unidic-pitch` | pitch accent on Word readings; shown only on Browse Word pages | folder once Word pages go |
| `ja-wiktionary` | Japanese Explanations of Word senses | folder (no Word sense explanations), unless Reading lookups show them |
| `tatoeba` | Sentences plus `jpn_indices` Word links | keep or drop; `examples` uses it |
| `examples` | Draft Examples for N5 Words and Kanji from Tatoeba (`index.ts:36,55`) | folder |
| `derived-links` | `wordContainsKanji` (variant), `sentenceUsesWord` (**keep**), `clipVoicesSentence` (variant), `supersededBy` (keep with JMdict) | variant |
| `grammar-seed`, `matcher-runs` | Grammar Points | keep |
| `server/publish.ts:31-49` | exports `kanji`, `word*`, `listening_clip`, `word_contains_kanji`, `clip_voices_sentence` | variant |
| `server/staleness.ts:5` `EDRDG_DATASETS` `jmdict`, `kanjidic` | monthly-refresh alarm | filter |
| `server/import-all.ts` | ordering comment "JMdict and KANJIDIC2 lead" | filter |

## Content-generation kinds

`slices/content-generation/kinds/index.ts` lists them.

| Kind | Depth |
|---|---|
| `example-sentence` (`subject.ts:64` `FACTS` `word`, `kanji`, `grammar_point`) | variant; keep Grammar Point |
| `answer-data` | generic; keep |
| `explanation` (`subject.ts`, Word sense or Grammar Point) | variant; drop the Word-sense branch |
| `proposals` `senseAlignment` (`alignment.ts`, Word senses and ja Wiktionary) | folder part; `mergeProposal` is Grammar Point, keep |
| `dialogue` (creates a `listening_clip` Study Item per levelled Grammar Point, `index.ts:44-98`) | folder, or recast as a text |
| `clip-selection` (single-Sentence Clips; not in `KINDS` and not called outside tests) | folder |
| `synthesise` (Sentence Audio plus Clip lines, `index.ts:48-95`) | keep or drop with Sentence Audio; Clip branch variant |
| `reading-passage` (Batch Text) | keep; depends on Word links through the checks |
| `practice-text` (`weakestKnown` over all Known items, `subjects()` per type) | keep; type variants inside |
| `server/request-level.ts:66-75` `batchesAt` builds dev Batch Texts from **Words** only | variant (switch to Grammar Points) |
| `server/request-level.ts` `--clips`, `requestDialogues` | variant |
| `server/world.ts` test world with a Word and a Kanji | variant |

## Content-approval rubrics and checks

| Where | Depth |
|---|---|
| `src/checks.ts:52-63` token→Word linking by lemma for every drafted Sentence | **keep** (Grammar Point Examples, texts) |
| `src/checks.ts:98` Example target `word` | variant |
| `src/checks.ts:124-151` `kanjiFacts`, `senseExplanationTarget` | keep `kanjiFacts` (Grammar explanations); drop the Word-sense branch |
| `src/passages.ts:49-82` `wordItem`, `kanjiItem`, `itemLabel` | variant |
| `src/drafts.ts:59` `sentenceUsesWord` in the unit | keep |
| `rubrics/example/v1, v2` | edit (Kanji and Word criteria) |
| `rubrics/explanation/v1` | edit (Word sense) |
| `rubrics/dialogue/` (Clip dialogue unit) | folder, or recast |
| `rubrics/proposals/v1` sense alignment | variant |
| `rubrics/refresh/` `superseded`, `unmatched-sense`, `stale-override`, `orphaned-override` | keep while JMdict is imported |
| `rubrics/refresh/` `level-disagreement` (KANJIDIC2 vs Tanos Kanji, `index.ts:76-95`) | variant |
| `rubrics/reading-passage`, `practice-text`, `grammar-fields`, `flags` | keep |
| `sampling/clips.ts`, `SAMPLE_KINDS` `listening-clip`, `dialogue`; four migrations with the `CHECK` list | folder plus variant (migration) |
| `sampling/verdict.ts:11-15` Word sense explanation → Word | variant |

## Job contracts

Defined in `core/content-graph/src/jobs/index.ts` and `slices/import/server/jobs.ts`.

| Job | Depth |
|---|---|
| `batch-text.generate` `itemIds` | keep (Grammar Point IDs) |
| `practice.generate` `kind: passage, dialogue` | keep; `dialogue` stays only if listening Practice Texts do |
| `listening.synthesise` `sentence`, `dialogue` targets | keep or drop with Sentence Audio. **Nothing in production enqueues it** (only the handler at `content-generation/server/index.ts:51`) |
| `content.generate`, `content.review` | keep |
| `import.kanjidic`, `import.kanjivg`, `import.tanos` | variant (drop with the sources) |
| `import.jmdict`, `import.yomitan`, `import.unidic`, `import.wiktionary-ja`, `import.tatoeba` | depends on which Word data stays |

## ADRs

| ADR | Depth |
|---|---|
| 0002 own IDs and overrides (JMdict, KANJIDIC2 keys) | edit if KANJIDIC2 goes |
| 0004 owned sub-entry IDs and derived links (Word contains Kanji, Clip voices Sentence) | edit: those links go, Word sub-entries stay |
| **0005 Kanji reviewed in context** | superseded |
| 0006 Grammar Points seeded once (mentions KANJIDIC2, KanjiVG refreshes) | edit |
| 0007 Level Candidates (Words from yomitan, Kanji from Tanos, jōyō rule) | edit: Kanji part goes, Word List levels stay for Sentence levels |
| 0009 Learning Path (one Track per type, Kanji → Word dependencies) | edit or supersede |
| 0010 reviewer approves (volume of Word and Kanji Examples) | edit numbers |
| **0013 Practice Texts after a Cleared Level** (every levelled Kanji Known) | superseded or amended: needs a new Cleared Level |
| 0015, 0017 serverless and showcase (VOICEVOX, Clip audio) | edit if Sentence Audio goes |
| 0016 local LLM (mentions Listening Clips) | edit |

## Docs

| Doc | Depth |
|---|---|
| `CONTEXT.md` | Study Item, Kanji, Word, Listening Clip, Track, Example, Known, Cleared Level, Exam Mode, Placement, Reading Passage ("marking a Word … as Known"), Sentence Audio |
| `docs/listening.md` | almost all of it (Clips, voices, Exam Mode, Learn, dictation). Practice Texts and Cleared Level sections need moving |
| `docs/review-answer-model.md` | Examples per type, Kanji meaning facet |
| `docs/learning-path.md` | Tracks, sort keys, dependencies |
| `docs/jlpt-levels.md` | Kanji sources, the derived rule, "Independence from Kanji" |
| `docs/content-graph.md` | nodes and links |
| `docs/import-pipeline.md` | schedule, derived links, Suspended items |
| `docs/licensing.md` | KANJIDIC2, KanjiVG, VOICEVOX |
| `docs/content-approval.md` | what is generated, the Listening Clips section |
| `docs/batch-text.md` | Kanji/Word batch-item checks, Mixed furigana |
| `docs/architecture.md:44-89` | `progress` exports `isLevelCleared`, slice table (`browse`, `listening`, `import`, `content-generation`), the job list |
| `docs/screens.md`, `docs/getting-started.md`, `docs/grammar-points.md` | mentions |
| `docs/build-plan.md:95-125` | history of #96-#100, #66, #82, #83, #95, #105 |
| `docs/walk-200.md`, `docs/research/*` | historical; leave |
| `docs/design/ibbun-mock.html` | superseded by Tide |
| `.agents/skills/verify-ibbun/features/*.md` | 16 feature files mention Kanji, Words or Listening |
| `apps/web/src/Home.tsx:49` | welcome copy "Kanji, words, grammar points and listening" |
| `apps/web/src/CommandMenu.tsx:102` | placeholder "Try “listen” or “kanji”" |

## e2e specs

| Spec | Depth |
|---|---|
| `slices/browse/tests/browse.spec.ts:8-9` (opens on the Kanji tab, `N5 Kanji` list) | edit |
| `slices/placement/tests/placement.spec.ts:7-18` (`All of N5 Kanji`) | edit |
| `slices/learn/tests/learn.spec.ts:10` (`Words` checkbox) | edit |
| `slices/dashboard/tests/dashboard.spec.ts:22-24` (progress Kanji, Words, Grammar; Listening door) | edit |
| `slices/listening/tests/listening.spec.ts` (Clip journey; "Know every Kanji of a level") | delete or rewrite |
| `slices/reading/tests/practice.spec.ts:9` ("once you know every kanji") | edit with Cleared Level |
| `slices/reading/tests/reading.spec.ts:17-19` (`Words` list) | keep if glosses stay |
| `slices/cram/tests/cram.spec.ts` (picks whatever the N5 fixture shows) | passes once the fixture changes |
| `slices/credits/tests/credits.spec.ts` (JMdict link) | keep if JMdict stays |
| `apps/worker/smoke/smoke.ts:38` (`where type = 'word'`) | edit |

## What Grammar Points and texts also rely on

1. **Token→Word links and Word levels.** Content Approval checks 1, 3 and 4 run on every Grammar Point Example and every text (`content-approval/src/checks.ts`, `authoring/checks/sentence.ts`). Sentence, passage and dialogue levels come from them (`levels.ts`). JMdict plus yomitan-jlpt-vocab plus editorial levels must stay as *data*. The `word` table needs its own key instead of the `study_item` FK, or `study_item` keeps non-studied rows.
2. **Word glosses in Reading.** `readingPassageOf` only returns Words that are visible Study Items. Lookups 404 unless `item.type === "word"` (`reading-api.ts:73-74`, `learn-api.ts:115-116`). A lookup is logged as a `lookup` Review against the Word's ID.
3. **"Within reach" in Batch and Practice Texts.** Words count as reachable when Known (`learner.ts:16-17`). Without Word Reviews only Placement can make a Word Known, so the check becomes level-only for Words.
4. **Mixed furigana** keys on Word Mastery (`progress/src/furigana.ts`; `learn/server/reading.ts`, `reading/server/text.ts`). With no Word Reviews every Word stays New, so Mixed behaves like On.
5. **Cleared Level** is "every levelled Kanji Known" (`progress/src/cleared-level.ts`; callers `reading/practice/server/practice-api.ts:41-45` and `listening/practice/server/practice.ts:53-56`). It gates every Practice Text, so it needs a Grammar Point definition before Kanji go.
6. **Kanji facts for Japanese Explanations.** Grammar Point explanations fail any Kanji that is neither levelled nor jōyō (`explanation.ts`; `checks.ts:124-134`), so KANJIDIC2 grade plus Tanos Kanji levels are still read.
7. **Sudachi tokens** are stored on every Sentence and used by Matcher Rules, checks and Sentence Audio kana. None of that depends on Words. Keep them.
8. **Sentence Audio** is used only by Listening Clips (as a fallback key) and by listening Practice Text dialogues, which need `s.audio` on every line (`listening/practice/server/practice.ts:39`). Learn, Reviews and Reading never play it, despite `docs/listening.md:9`.
9. **`Word contains Kanji`** feeds only the Word path dependency, the Kanji Example source (`import/sources/examples`), Kanji Example teaching (`learn/server/teach.ts`, `reviews/server/prompts.ts`) and Browse. Nothing on the Grammar Point side reads it.

## Unconfirmed

- Whether the production database holds Kanji, Word or Clip Reviews from real Learners. Only the schema and code were read, not data.
- Whether `listening.synthesise` is triggered by hand (a REPL or script outside the repo). No in-repo producer exists.
