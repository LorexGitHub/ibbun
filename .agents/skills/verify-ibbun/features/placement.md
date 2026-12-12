# placement

A logged-in Learner opens Placement, picks a JLPT Level and ticks the Grammar Points they already know (issue #362, decided in #328). "Mark as Known" records a `manual` Review for each newly ticked point, which makes it Known. A Known row is dimmed, pressed and locked, and a later scheduled Review still checks it. The screen is a Tide screen (ADR 0024): the sea rises as points are ticked.

## Sub-features

- `placement-ledger` shows the level as one row per Grammar Point (`list "N5 Grammar Points"`): the pattern, its meaning and the first approved Example with the target underlined. Known rows are pressed and disabled. There are no Kanji or Word tiles and no Track switch.
- `placement-tray` is the one-line tray in the seabed listing the ticked patterns joined by `·`, or `Nothing ticked yet`. It never wraps and ends in an ellipsis when it is full.
- `placement-water` raises the water as points are ticked (low tide 0.24, high tide 0.36 of the height); the surface shows the number ticked.
- `placement-all` is the button "I know all of these": it ticks every point of the level that is not Known, and lets them all go on a second press. On a phone it sits in the sky, not the seabed.
- `placement-level` switches between N5 to N1; a level with no content says "No N1 Grammar Points yet.".
- `placement-submit` is the button "Mark as Known": it records one `manual` Review (`source: placement`) per newly ticked point, in one transaction, and reports how many.
- `placement-guard` answers 401 without a session; 400 for a level that is not N5 to N1, any query parameter (repeated or not), an unknown body key, an empty, repeated or over-2000 `studyItemIds`, a malformed id, invalid JSON, or a point not on the level or a Kanji or Word; 415 for a body that is not `application/json`; 413 for a body over about 130 KB. Every error is `{ "message": ... }`.
- `placement-recheck` leaves each placed point scheduled: it comes due for a normal Review later.

## How to get to it (user POV)

- Log in, then choose **Placement** in the nav, or open `http://localhost:5173/placement`.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.
- The N5 fixture is loaded: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`.
- A verified Learner exists and is logged in (account slice).

- **Ledger.** Open `/placement`. Run `verify.sh shot /placement placement/ledger`. The ARIA snapshot has a `group "JLPT Level"` with `N5` pressed, a `list "N5 Grammar Points"` of ten buttons, none pressed, and the buttons `I know all of these` and `Mark as Known` (disabled).
- **Tick and mark.** Press the first row. The tray shows its pattern, the surface number reads `1` and the water is higher than before. Press `Mark as Known`. The status reads `1 marked as Known.` and that row is now dimmed, pressed and disabled.
- **Whole level.** Press `I know all of these`: every enabled row is pressed and the tray lists them. Press it again: none are.
- **Stored value.** Reload `/placement`: the row is still pressed and disabled. Then `psql "$DATABASE_URL" -c "select kind, passed, detail->>'source' from progress.reviews where learner_id = '<id>'"` shows one row: `manual | t | placement`.
- **Strict input.** `curl -X POST` the level with `content-type: text/plain` (415), with `{"studyItemIds":["<id>","<id>"]}` (400, repeated id), with an extra key (400), and `GET /api/placement/N9` (400).
- **Not twice.** Tick the same point through the API again (`curl -X POST` with the session cookie): the answer is `{"recorded":0}` and the row count stays 1.
- **Empty level.** Press `N1` on the fixture. It says `No N1 Grammar Points yet.` and `Mark as Known` is disabled.
- **Two sizes.** At 1440×900 and 390×844 the page has no scrollbar (the ledger scrolls inside the sky with a fade) and the tray stays on one line.
- **Slice spec.** Run `pnpm exec playwright test --project=learner slices/placement`. It passes.
- **One level.** Open `/placement?level=n4`: the N4 list loads, and the `group "JLPT Level"` is gone because the "Level filter" in the header holds the levels.

## Gotchas

- Untick is not offered for Known points: once Known, always Known (ADR 0001).
- The `learner` Playwright project exists only once `slices/account/register.ts` does; until then drive the screen by hand.
- Only the N5 fixture has content, so N4 to N1 are empty in dev until the content import (#190) has run.
- A point with no approved Example still shows, with pattern and meaning only.
- The list route reads one Content Graph page per point to get its Example, so a level of a few hundred points makes that many reads.

## Keys

- **Enter** is **Mark as Known**, off while nothing is ticked. A focused row keeps Enter and Space for itself.
- A key never runs while the Learner types in a field (Enter excepted), while a dialog is open, or with Ctrl, Alt or ⌘ held. Each key shows as a small `kbd` mark on its button, hidden on touch screens, and the button carries `aria-keyshortcuts`.
