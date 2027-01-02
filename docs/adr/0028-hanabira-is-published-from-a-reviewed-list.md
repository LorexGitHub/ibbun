# ADR 0028: hanabira's own content is published from a reviewed list, and an approved Example is enough to study

- Status: Accepted
- Date: 2026-12-23
- Decided in: [Make N5–N1 studyable from hanabira](https://github.com/LorexGitHub/ibbun/issues/520)
- Supersedes parts of: [ADR 0022](0022-grammar-points-made-studyable-level-by-level.md)

ADR 0022 made Grammar Points studyable with generated Japanese Explanations, generated answer data and a review of every draft. After weeks of it 64 of 143 N5 points were studyable, N4 to N1 had none, and the Content Approval queue held hundreds of entries that only the supervisor could settle. The seed already holds what a lesson needs: a meaning, an English explanation, and 3,310 Sentences with a translation. What it lacks is where the Grammar Point sits in each Sentence.

So:

- **Studyable means an approved Example.** The Japanese Explanation is optional. A Grammar Point without one still shows hanabira's meaning and notes. A Learner who turned the English translation off sees it anyway on a point with no Japanese Explanation, so a card is never without help.
- **hanabira's Sentences are published from a reviewed list.** Each Sentence was read once, with its blank and the reading of the blank written down in `slices/import/sources/grammar-seed/hanabira-review.json`. The import turns exactly those into approved Examples and approves their Grammar Points. A Sentence that is not in the list is never published.
- **Hints, alternates and known wrong answers are optional.** The hint is the point's meaning. Accepted answers are the blank and its reading.
- **Repeats are Retired.** hanabira lists many patterns twice, some at two levels. The list names the point that is kept, normally the one at the easier level. The other is Retired once the kept one has an Example.
- **The supervisor's decisions stand.** Publishing overrides the reviewer agent, never the supervisor, and each approval is recorded as derived from `hanabira-review`.
- **The blank holds what the card says.** The text after a blank never repeats the end of the Grammar Point's card, so `広【くないです】。` and not `広【くない】です。` (#642). The text before it never repeats the start of the card either, so `寿司【が一番】好きです。` and not `寿司が【一番】好きです。` (#661). The list keeps each point's title so that a test can check this. A repeat that is correct Japanese is named in the test with its reason.
- **A changed blank corrects the published Example in place.** The Example keeps its id, so Reviews and schedules go on. An Example whose records the supervisor decided on is left as it is.
- **The seed is pinned** to the hanabira commit that was reviewed, because the list names points by their place in its files.

Generation stays for what hanabira cannot give: Tanos-only points, Batch Texts and Practice Texts, and top-ups.

## Considered Options

- **Keep generating and reviewing.** Better answer data and Japanese Explanations, but every level waits on the supervisor.
- **Publish every hanabira Sentence with a blank found by a pattern.** No reading needed, but about 950 of the 3,310 are repeats, show the pattern twice or not at all, or are wrong Japanese.
- **Store only patterns and a list of Sentences to skip.** Smaller, but a Sentence nobody read would be published as soon as hanabira changed one.

## Consequences

- On the local database 701 Grammar Points are studyable: N5 132, N4 109, N3 103, N2 164, N1 193.
- hanabira's Examples have no nudge for answers that are correct Japanese but not the target. Such an answer fails until alternates are added.
- 32 hanabira points have no usable Sentence and stay as they were. Tanos-only points stay drafts.
- The review was done by an agent, not a native speaker. A Learner's answer flag stays the way to report a bad Example.
