# placement

A logged-in Learner opens Placement from Cards, picks a JLPT Level and chooses the cards they already know (issue #362, decided in #328; rebuilt as karuta in #575). "Mark as Known" records a `manual` Review for each chosen Grammar Point, which makes it Known, and leads to the box at that level. A later scheduled Review still checks it. The screen lies on the karuta table ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)) with the rail, where Cards is current; it is not a session.

## Sub-features

- `placement-shelf` is `list "N5 cards"`: a card for each Grammar Point of the level that is not Known, with its meaning in short printed below (the translations quoted in it, else without "Used to express"), cut after two lines; the whole of it is the `title`. The button's name is the point's title and meaning. A chosen card is pressed: it lifts, leans and gets a gold edge. Known points are not on the shelf. No Examples are shown.
- `placement-dock` is the panel at the bottom: the last eight chosen cards in small (three on a phone), `status` "2 chosen" or "Nothing chosen yet", and "Mark as Known", off while nothing is chosen. A card the Learner presses flies into it (620 ms).
- `placement-all` is the button "I know all of these": it chooses every card on the shelf, and lets them all go on a second press. It is absent when the shelf is empty.
- `placement-level` is `group "JLPT Level"`, N5 to N1. `?level=n4` in the address picks the level to start with; the header's "Level filter" does not show here. A level with no content says "No N1 cards yet.", one that is wholly Known "Every N5 card is already in your box.".
- `placement-submit` is "Mark as Known": it records one `manual` Review (`source: placement`) per chosen point, in one transaction. The chosen cards sweep off the shelf, then `/browse?level=<level>` opens. When it can't be saved the choice stays and the panel says "Not saved. Try again.".
- `placement-guard` answers 401 without a session; 400 for a level that is not N5 to N1, any query parameter (repeated or not), an unknown body key, an empty, repeated or over-2000 `studyItemIds`, a malformed id, invalid JSON, or a point not on the level or a Kanji or Word; 415 for a body that is not `application/json`; 413 for a body over about 130 KB. Every error is `{ "message": ... }`.
- `placement-recheck` leaves each placed point scheduled: it comes due for a normal Review later.

## How to get to it (user POV)

- Log in, choose **Cards** in the rail, then **Placement**. Or **Your way up**, then **Placement** at a level. Or open `http://localhost:5173/placement`.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.
- The N5 fixture is loaded: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`.
- A verified Learner exists and is logged in (account slice), with N5 points that are not Known.

- **Shelf.** Open `/placement`. Run `verify.sh shot /placement placement/shelf`. The ARIA snapshot has `group "JLPT Level"` with `N5` pressed, `list "N5 cards"` with a button for each point that is not Known (ten for a new Learner), none pressed, `I know all of these`, and `Mark as Known` (disabled). In `navigation "Main"`, Cards is current.
- **Choose and mark.** Press the first card. The panel reads `1 chosen` and holds the small card. Press `Mark as Known`. The address becomes `/browse?level=n5` and the card stands under Young.
- **Whole level.** Press `I know all of these`: every card is pressed. Press it again: none are.
- **Stored value.** Go back to `/placement`: the card is gone from the shelf. Then `psql "$DATABASE_URL" -c "select kind, passed, detail->>'source' from progress.reviews where learner_id = '<id>'"` shows one row: `manual | t | placement`.
- **Strict input.** `curl -X POST` the level with `content-type: text/plain` (415), with `{"studyItemIds":["<id>","<id>"]}` (400, repeated id), with an extra key (400), and `GET /api/placement/N9` (400).
- **Not twice.** Tick the same point through the API again (`curl -X POST` with the session cookie): the answer is `{"recorded":0}` and the row count stays 1.
- **Empty level.** Press `N1` on the fixture. It says `No N1 cards yet.` and `Mark as Known` is disabled.
- **Slice specs.** Run `pnpm exec playwright test --project=learner slices/placement`. `shelf.spec.ts` checks six sizes (nothing cut, no sideways scroll, targets of 44px), every text at 4.5 to 1 in the eight looks, and that nothing moves under reduced motion. With `PLACEMENT_SHOTS=<folder>` it saves screenshots.

## Gotchas

- Once Known, always Known (ADR 0001), so a Known point can't be taken back here.
- `placement.spec.ts` marks a point of the seeded Learner as Known on each run. After ten runs on one database the N5 fixture is used up and the spec fails: seed a new database.
- Only the N5 fixture has content, so N4 to N1 are empty in dev until the content import (#190) has run.

## Keys

- **Enter** is **Mark as Known**, off while nothing is chosen. A focused card keeps Enter and Space for itself.
- A key never runs while the Learner types in a field (Enter excepted), while a dialog is open, or with Ctrl, Alt or ⌘ held. Each key shows as a small `kbd` mark on its button, hidden on touch screens, and the button carries `aria-keyshortcuts`.
