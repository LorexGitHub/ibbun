# ADR 0029: Karuta, sentences are read and Grammar Points are taken

- Status: Accepted
- Date: 2026-12-24, amended 2026-12-27 (see [Amendment](#amendment-2026-12-27))
- Supersedes: [ADR 0024](0024-tide-visual-design.md) (Tide), one screen at a time as each is rebuilt
- Builds on: [ADR 0001](0001-fsrs-6-and-anki-style-mastery.md), [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md), [ADR 0027](0027-batch-text-every-n-learn-batches.md)

## Context

The owner found Tide not Japanese enough: Japanese type on a Western layout. Twenty-five directions, flat and 3D, were sketched on Today and the owner picked **karuta**. It was then carried across Today, Reviews, Learn, the writing of a Batch Text, Reading and the Library as a clickable prototype, which the owner approved on 2026-12-24.

The generated Sentences and texts are the point of ibbun, and in Tide they shared the screen with a number and a sea. In karuta a card is read out and the players take the card that matches it, so the Sentence comes first by the rules of the game.

The prototypes are in `slices/dashboard/web/prototype/` on the `prototype/ui-refresh` branch: `pnpm prototype:karuta` for this one, `pnpm prototype:ideas` for the twenty-five. They are throwaway code and never merge.

## Decision

**The rule.** A Sentence is a **reading card** (読み札): large, upright, on paper with a green edge. A Grammar Point is a **grab card** (取り札): its pattern alone, handwritten. No screen shows a Grammar Point without a Sentence or a way to its Sentences.

These are names for how things look. The domain terms in [CONTEXT.md](../../CONTEXT.md) do not change: code, issues and data still say Sentence, Example and Grammar Point.

**Screens.**

- **Today** is the mat. The first due Review is on it, ready to answer. Under it are the next Unread text and the next Learn batch. Both step away once the Learner starts. The session then runs in place, on the same mat, and **Done for now** brings Today back. The streak is on the Learn slip. The way up through the JLPT Levels leaves Today and belongs in Cards, which leads to the level pages. The "Where to?" search is gone: every place is on the rail or reached from it, and the account button ends the rail (2027-01-02).
- **Reviews** use the same mat. After an answer the full Sentence stays until **Next**, and **Another sentence** shows the Grammar Point's other approved Examples. That is reading, never a Review.
- **Learn** shows the grab card with approved Examples first, without their translations. Turning the card shows the meaning, formation, Japanese Explanation and translations. A point with a single approved Example shows that one.
- **Writing** shows the Batch Text's Grammar Points on the mat while it is generated. The states shown are the job's real states. If the text is late, the Learner is told and moves on, as today.
- **Reading** sets a text upright, right to left, with a switch to sideways. Highlighting, Lookups, Comprehension Marks and Confidence work as they do now.
- **Library** is a box of cards. New Grammar Points lie face down, with their pattern and meaning printed below. A Grammar Point's page leads with its Sentences and the texts it was met in.

**Tapping and typing.** Taking a card is recognition, which is easier than recall, so it must not stand in for typing everywhere:

| Where | Answer |
|---|---|
| Learn's quiz | Tap |
| Reviews of a Learning or Relearning Grammar Point | Tap |
| Reviews of a Young or Mature Grammar Point | Cards face down, type |

- A Learner can turn the cards face down at any time and type everything. The choice lasts for the session. They can't turn them up for a Young or Mature point.
- Wrap-Up and Ghosts follow the Mastery the point had when the session began.
- The Review log records whether an answer was tapped or typed, as an additive field in the Review's detail. The scheduler treats both as a pass or fail (ADR 0001). With the field in the log, the rule can be judged on real data and changed by replaying it.

**Which cards lie on the mat.** A card that also fits the Sentence would mark a right answer as a miss, so:

- The server picks up to eight cards: the target, and others from its JLPT Level, those the Learner has met first.
- `grade()` can't pick them. Stored answers are whole phrases (上手に), so it would let the card に lie beside them. A card stays off the mat when its pattern occurs in the target, an accepted answer or an Alternate, when it contains the target's pattern, when the graph links the two, or when their English meanings share a word that says something. This leaves off some fair cards, and that is fine: each of the 2,503 approved Examples on 2026-12-24 still had at least 80 to choose from.
- So a tap is always graded. The Alternate's nudge is only for typing.
- The mat depends on the Example and the day, so loading a session again does not lay other cards.
- A card prints the Grammar Point's pattern without the English and the marks in its title (`patternOf` in `core/content-graph`): `Verb て いる ところ` prints ているところ.
- Stored answers don't list every fit, so **My answer was right** stays on tapped misses and feeds the same queue.

**Look.** Tatami, paper, green card edges, lacquer green for navigation and actions, and vermilion for the one primary action. Shippori Mincho B1 for Sentences and headings, Klee One for grab cards, Zen Kaku Gothic New for the interface. Tide's five looks and its sea go. There is one look, with a light and a dark version: daylight and lamplight.

**3D.** Only the mat is 3D. It is an enhancement:

- The cards are real buttons in the page, tilted, lifted, turned and swept away with CSS 3D transforms. There is no canvas and no 3D library, so there is nothing extra to download, the type stays sharp, and what is tapped is what is seen.
- A browser without 3D transforms shows the same buttons flat. The taken card keeps its gold edge there, because the lift is lost.
- The cards lie in the plane of their tray, so the tray must not take taps (`pointer-events: none`). Otherwise some taps land on the tray.
- Under reduced motion, cards appear and go in place.

**Phones come first.** Each screen is designed at phone size, then given more room. The first prototype did it the other way round, and with a phone browser's own bars showing, the mat shrank to an 83px strip.

- **Upright phone:** the Sentence on top, the mat in the middle, actions in a panel at the bottom under the thumb. The panel swaps its content after an answer. The mat keeps its size, and a taller result slides over its lower part.
- **Typing:** the answer field moves up, right under the Sentence, so the keyboard covers only the face-down cards.
- **During a session** (Reviews, Learn's quiz, a text being written or read) the bottom bar goes, and a way out sits at the top.
- **Sideways phone:** mat on the left, Sentence on the right.
- **Long Sentences** are set smaller until they fit, never below 15px. The longest approved Example on 2026-12-24 has 45 characters.
- **Short phones** drop the Unread text and next batch from the mat. Their counts on the bottom bar stay.
- Everything tapped is at least 44px in both directions, cards on the mat included. Words and grammar inside a text are the exception. Fields use 16px type or larger, so iOS does not zoom.
- Layouts respect safe areas and use the visible height, not the full screen height. Nothing depends on hover or on number keys.
- Every screen is checked at 360x560, 390x664, 430x800, 780x340 and 768x1024 in the browser tests: no sideways scroll, no cut Sentence, the main action on screen. The mat is also tried on a real iPhone and a mid-range Android before Reviews are deployed to Learners. Merging does not deploy.

**Navigation.** Today, Learn, Read and Cards, each with its count: a rail on the left, a bar at the bottom on phones. Placement and Cram are reached from Cards, and Settings from the account menu. Every entry has an English name.

**Attribution:** the EDRDG acknowledgement stands once, in Settings, not on every screen (changed 2026-12-28, [licensing.md](../licensing.md#where-attribution-appears)). Inline credits are unchanged.

## Alternatives considered

- **Tap everywhere.** The most like the game, but it would call points Mature that the Learner can only recognise.
- **Type everywhere**, as now. The strictest, but the cards would be decoration.
- **A stamp book with one 3D reward.** It was recommended for daily use. The owner chose karuta because the study happens on the home screen.
- **three.js on a canvas.** The prototype used it and this ADR first chose it. The transforms give the approved look without the download, a second copy of every card to keep in step with the buttons, or a fallback for a missing WebGL. Cards cannot bend or collide, which karuta does not need.
- **3D on every screen.** Slower, and a long text reads better on flat paper.
- **Keep the five looks.** Five palettes over tatami and paper would undo the material the design rests on.

## Consequences

Build order, one pull request each:

1. `platform/ui`: tokens, fonts, reading card, grab card, the mat, and the rail. It sits beside Tide, and a screen opts in.
2. `reviews`: the server's choice of cards, tapping, typing face down, and the tapped-or-typed field.
3. Today: `reviews` registers its mat as a `home` widget, and `dashboard` keeps the Unread text and the next batch as a `home-beside` widget. The app hands one to the other. Neither imports the other ([architecture.md](../architecture.md#dependency-rules)).
4. **Another sentence** on an answered Review. It needs an endpoint for a Grammar Point's other approved Examples, so it comes after the Reviews screen.
5. `learn`, then `reading`, then `browse`.
6. `cram`, `placement`, `account` and `credits`. They have not been prototyped.
7. Remove Tide and rewrite `platform/ui/design.md`. Until then that file describes the screens not yet moved.

- Both designs are live while this is built, so moving between an old and a new screen will look uneven.
- A Learner's saved look is dropped. Light, dark or match my device is kept.
- The browser tests that come with Reviews tap every card at each size, because a missed tap on a tilted card does not show in a unit test.
- Not verified yet: a real phone, the tilt in Safari (Playwright's WebKit on Windows has no 3D), 3D speed and battery use, and a real Japanese IME.

## Amendment, 2026-12-27

The owner tried a second prototype of the whole app and chose the following. Where it differs from the text above, this section holds.

- **Four looks**, each with a light and a dark version, chosen in Settings: Tatami (green, the default), Indigo, Red felt and Snow. They change the colour of the mat, the lacquer and the card edges, not the material. Every look sets the same roles in `platform/ui/src/palettes.css`, and `looks.test.ts` holds every text at 4.5 to 1 or more, also where the sun falls on the mat. A look saved before this becomes Tatami and keeps its light or dark.
- **Paper doors** slide shut and open again when the Learner goes from one place to another (Today, Learn, Read, Cards and the rest). Moves inside a place have no doors. Under reduced motion there are none.
- **Cards** (the Library) is a lacquer box with a part for Learning, Young and Mature. New cards lie face down under it. The pressed card flies to its page, turning over if it was face down, and flies back. The page leads with the card, then its meaning, then its Sentences. Under them are the texts it was met in, a widget of `reading`.
- **"Done"** is the one label for the way out of a session and for ending a text. "Done for now" and "I read it" go.
- **A story is written and read on one screen.**
- **No scrollbars are shown**, and text must fit its card.
- **Login is a 3D box of cards** that opens as the Learner gets in, followed by the paper doors. Sign-up at `/signup` and the two password screens stand before the same box, which stays open between them (2026-12-28). So does the front page a visitor meets at `/`, with "What's inside" below the box (2026-12-28). These are the only screens with a canvas and a 3D library, loaded only there. Without WebGL, or under reduced motion, the same form stands on a still picture.
- **The rest of the build order** goes to the branch `karuta-box` and reaches `main` in one pull request, so Learners never meet half of each design: Today and Reviews; Learn, the story and Reading; Cram; Placement and the level pages; Settings, login and sign-up; Credits, Approval and Import. Tide, the `look` flag that chose between the two frames, the dock and the levels in the top line are removed.
