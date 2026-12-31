# ibbun

A Bunpro-like app for learning Japanese grammar from JLPT N5 to N1: Grammar Points, studied through spaced Reviews of example Sentences and met again in whole texts.

## Language

### Content

**Content Graph**:
The stable set of facts about Japanese that ibbun teaches from: Study Items, Sentences, Reading Passages and the typed links between them. It says nothing about order.
_Avoid_: Curriculum, database, corpus

**Learning Path**:
The swappable rules that decide in what order Grammar Points are offered to a Learner from their Active Levels, and whether any are locked. Each level's order is strict; ties within it are broken differently for each Learner.
_Avoid_: Curriculum, deck order, syllabus

**Active Level**:
A JLPT Level (or Unlevelled) whose Grammar Points a Learner has chosen to be offered in Learn. Each level's Grammar Points are strictly ordered.
_Avoid_: Track, deck, lane, queue

**Locked**:
A New Study Item that Learn won't offer yet, because earlier items of its level haven't been introduced. A Learner can still start it with Learn now.
_Avoid_: Gated, hidden, unavailable

**Study Item**:
Anything a Learner reviews and gains Mastery of. Only Grammar Points are Study Items.
_Avoid_: Card, item, reviewable, note

**Kanji**:
A single Chinese character, kept only as dictionary facts (its jōyō grade and JLPT Level) for checking text. It is not a Study Item.
_Avoid_: Character, glyph

**Word**:
One dictionary entry, kept as dictionary data: Sentences link their tokens to Words, take their levels from them and show their glosses. Its written forms, readings and senses all belong to the one Word. It is not a Study Item and is never Known.
_Avoid_: Vocab, vocabulary item, term

**Grammar Point**:
One meaning of a named grammatical pattern, such as 〜てしまう, as a Study Item. Its casual and polite variants and contractions (ちゃう) are forms of the one Grammar Point; a pattern with two unrelated meanings is two Grammar Points.
_Avoid_: Grammar rule, construction

**Matcher Rule**:
A token pattern stored on a Grammar Point that finds Sentences which may demonstrate it. It only proposes links; Content Approval decides.
_Avoid_: Regex, detector, tagger

**Sentence**:
A single Japanese sentence with its translation. It is not a Study Item; it is how Study Items get reviewed and practised.
_Avoid_: Example, phrase

**Example**:
A Sentence chosen to review one particular Grammar Point, with its target marked: the part to blank out. Most Sentences that merely use a pattern are not Examples of it.
_Avoid_: Question, prompt, card, example sentence

**Accepted Answer**:
An answer to an Example that passes: a written form plus its kana reading.
_Avoid_: Correct answer, solution

**Alternate**:
An answer to an Example that is correct Japanese but not the target. It shows a nudge and is not graded, and the Learner tries again.
_Avoid_: Synonym, also-correct answer

**Known Wrong Answer**:
A common mistake stored on an Example with an explanation. It is graded as a fail and the explanation is shown.
_Avoid_: Blacklist, trap answer

**Reading Passage**:
A longer Japanese text to read. It is not a Study Item and is read, never reviewed: Lookups are logged, and only marking a Grammar Point as Known in it counts.
_Avoid_: Article, story, text

**Lookup**:
A Learner opening a Word's gloss or a Grammar Point from a text. It is logged as Learner data; it is not a Review.
_Avoid_: Lookup review, click

**Batch Text**:
A Reading Passage generated for one Learner after every N Learn batches (N is the Learner's `batchTextEvery`, 3 or 5): the main-flow text, read straight after the quiz of the Nth batch. The texts of one trigger together cover the Grammar Points of the last N Learn batches, split into texts of 4–5 points. Each is a story of its own with two characters, and is read, never reviewed. It is not approved; it is shown with its Confidence. It is not a Study Item.
_Avoid_: Lesson text, story, recap

**Confidence**:
How far a Batch Text can be trusted, shown to the Learner: High (green) when it passed the automatic checks and the reviewer flagged nothing, Medium (amber) when the reviewer flagged something and the fix passed the checks, Low (red) when the fix failed the checks.
_Avoid_: Quality score, approval state, rating

**Comprehension Mark**:
The ✓ or ✗ a Learner sets by hovering a highlighted Grammar Point in a Batch Text, to say whether they understood it. It is Learner data, not a Review.
_Avoid_: Self-grade, understood flag, rating

**Genre**:
The kind of text a Batch Text is (story, diary, letter, dialogue…). Code picks it, never the model.
_Avoid_: Passage type, style

**Setting**:
Where and when a Batch Text's story happens. Code picks it from a pool tagged with situations, never the model.
_Avoid_: Scene, topic

**World**:
The kind of reality a Batch Text's story lives in: everyday, or a fiction type such as "time loop". It has a lowest JLPT Level.
_Avoid_: Theme, universe

**Place**:
Where a Batch Text's story happens. It belongs to a World and is tagged with situations. It replaces Setting and leaves the time to the model.
_Avoid_: Location, scene

**Plot Shape**:
How a Batch Text's story moves, such as a misunderstanding or a small mystery.
_Avoid_: Plot, template

**Theme Word**:
A Word that belongs to a World, with a checked reading and an English meaning. A story may use it even above the text's level.
_Avoid_: Keyword, vocabulary item

**Blind Spot**:
A known model mistake that the automatic checks reject by pattern, such as 泳ぐ conjugated wrongly, 静かにしないで, or 〜たことがある with a specific time.
_Avoid_: Banned phrase, error list

**Unread**:
A Batch Text the Learner has not finished reading. It waits on Today and in Reading.
_Avoid_: Pending, new text

**Practice Text**:
A Reading Passage that a Learner generates for themselves at a Cleared Level. It is private to them, practice only, and not a Study Item.
_Avoid_: Custom text, generated passage, exercise

**JLPT Level**:
The JLPT level (N5 to N1) a Grammar Point, Word or Kanji is judged to belong to. Every level is an estimate, because the JLPT publishes no official lists.
_Avoid_: Grade, difficulty

**Unlevelled**:
The bucket for Grammar Points, Words and Kanji with no JLPT Level. A Learner only studies its Grammar Points by making Unlevelled an Active Level.
_Avoid_: N0, beyond N1, other

**Level Candidate**:
One source's opinion of a Grammar Point's, Word's or Kanji's JLPT Level, with its own Provenance: Editorial, List or Derived. The current JLPT Level is the Approved candidate that ranks highest, in that order.
_Avoid_: Level assignment, level tag

**Japanese Explanation**:
A Japanese-only, full-kanji definition of a Grammar Point, written the way a Japanese dictionary would explain it. It sits alongside the English meaning.
_Avoid_: Nuance, definition, monolingual gloss

### Trust and origin

**Provenance**:
Where a piece of content came from (which dataset and version, or that it was generated, and how, and from which inputs) and under what licence. It is recorded internally for every record and our own corrections. Learners never see Provenance itself; they see the Attribution made from it.
_Avoid_: Source, origin, credit

**Attribution**:
The credit a Learner sees because a licence requires it: a dataset acknowledgement, a contributor's name or a link back. It is always worked out from Provenance, never written by hand.
_Avoid_: Credit, source, Provenance

**ibbun-owned**:
Content written or generated by ibbun without any ShareAlike input. Everything else stays under the licence of what it came from.
_Avoid_: Original, our content, proprietary

**Content Approval**:
The decision that a piece of content is fit to show Learners. Content is a draft until approved; only approved content reaches Learners, except Batch Texts, which carry a Confidence instead. The reviewer agent decides after automatic checks; the supervisor sees escalations and samples.
_Avoid_: Moderation, review (Review means something else)

**Approval Decision**:
One recorded Content Approval outcome for one record (approved, rejected, escalated or retired), with who decided and why. They are append-only; a record's approval state is its latest one.
_Avoid_: Verdict, review result

**Generation Request**:
A standing need for generated content on one target, such as Examples for a Suspended Grammar Point. It allows 3 attempts and is done when a draft is approved.
_Avoid_: Generation job, task, prompt

**Generation Run**:
One model call made for a Generation Request, recording the model, prompt version and inputs. Generated Provenance points at it.
_Avoid_: Completion, call, generation

**Retired**:
Content withdrawn from Learners and the Learning Path but kept, so past Reviews still make sense. Content Learners may have met is retired, never deleted.
_Avoid_: Deleted, archived, removed

**Superseded**:
Retired because an upstream dataset merged it into another record, its successor. The successor is a separate record; a Learner's progress does not carry over to it.
_Avoid_: Merged, replaced, redirected

**Override**:
Our own correction to imported content, kept apart from it so a refresh can replace the imported data and re-apply our corrections. An Override whose imported value has changed since is Stale; one whose target is gone is Orphaned.
_Avoid_: Edit, patch, fix

**Import Run**:
One refresh of one dataset from one upstream version, with a report of everything it added, changed, retired and flagged.
_Avoid_: Sync, import job, update

**Import Hold**:
The right to run an import or a rebuild of derived links, which one machine has at a time. It names the machine and expires when that machine stops renewing it.
_Avoid_: Lock, mutex, lease

**Suspended**:
A Grammar Point without an approved Example, so it can't be reviewed or met in Learn until one is approved.
_Avoid_: Paused, disabled, hidden

### Learning

**Learner**:
A person with an account who studies in ibbun.
_Avoid_: User, student

**Supervisor**:
The human who oversees ibbun: sees escalations, samples approved content and manages accounts. A Supervisor is also a Learner.
_Avoid_: Admin, moderator

**Review**:
One attempt by a Learner to recall a Study Item, recorded permanently.
_Avoid_: Quiz, card, test

**Mastery**:
How well a Learner currently knows a Study Item, derived from their Reviews. It is always one of New, Learning, Young, Mature or Relearning.
_Avoid_: Level, tier, stage, progress, strength

**New**:
The Mastery of a Study Item the Learner has not yet met in Learn.
_Avoid_: Unseen, locked

**Learning**:
The Mastery of a Study Item the Learner has met in Learn but has not yet passed a scheduled Review of.
_Avoid_: Apprentice, beginner

**Young**:
The Mastery of a Known Study Item that the Learner is not yet expected to remember for three weeks.
_Avoid_: Familiar, adept

**Mature**:
The Mastery of a Known Study Item the Learner is expected to remember for three weeks or more. It is the highest Mastery; nothing is ever finished or retired from Reviews.
_Avoid_: Mastered, burned, done

**Relearning**:
The Mastery of a Known Study Item right after a Lapse, until it is passed again.
_Avoid_: Failed, reset

**Lapse**:
Failing a scheduled Review of a Known Study Item.
_Avoid_: Miss, mistake, demotion

**Known**:
A Study Item a Learner has passed a scheduled Review of at least once, or has claimed to know. Once Known, always Known; a claim still gets checked by a later Review.
_Avoid_: Mastered, learned

### Studying

**Learn**:
A Learner's first meeting with a batch of New Grammar Points, ending in a quiz that must be answered fully correctly before they go into Reviews. Every Nth batch is followed by its Batch Texts.
_Avoid_: Lesson, unlock

**Wrap-Up**:
The end of a review session, where every Study Item missed in it is asked again until answered correctly. Only the first answer in a session counts toward Mastery.
_Avoid_: Retry, redo

**Ghost**:
An extra, short-lived re-test of the exact Example a Learner missed. It never changes Mastery.
_Avoid_: Leech, extra review

**Cram**:
Practice on chosen Grammar Points that leaves Mastery and statistics untouched.
_Avoid_: Practice mode, self-study

**Cleared Level**:
A JLPT Level whose every levelled Grammar Point is Known to the Learner, leaving out Suspended and Retired ones. A level with no such Grammar Point is not cleared, and Unlevelled is never cleared. Once cleared, it stays cleared, even when new Grammar Points join the level. It unlocks Practice Texts for that level.
_Avoid_: Completed level, finished, passed level

**Placement**:
A check where a Learner marks the Grammar Points of a JLPT Level they already know, making them Known.
_Avoid_: Knowledge check, level test
