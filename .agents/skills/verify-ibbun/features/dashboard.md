# dashboard

The Today screen a Learner lands on at `/`, and every JLPT Level's own page at `/level/n5` to `/level/n1`, both in Tide's zones ([ADR 0024](../../../../docs/adr/0024-tide-visual-design.md), [#368](https://github.com/LorexGitHub/ibbun/issues/368)). The data comes from `GET /api/dashboard/today`; Today is the dashboard's widget in the shell's `home` slot.

- **Today.** Sky: the greeting and streak in small caps, one line about the Reviews and the "Where to?" search. Surface: the Grammar Point Reviews due as one large number on the right (display type, printed dry above the waterline and wet below it). Seabed: the Unread text line, the next step and the second step, then Mastery by JLPT Level as a stepper from N5 to N1 (its "Your way up to N1" heading is visually hidden, still read out).
- **The sea's level** follows Grammar Point Reviews due on a 0–30 gauge between Today's low tide (0.36) and high tide (0.66): nothing due rests at low tide, 15 is half way, 30 is high tide. Above 30 the water stops rising and the number still shows the real count.
- **The Level page** has the same tides; its sea follows *that level's* Grammar Points due on the same 0–30 gauge, and its number is that count with "due" after it.
- **Short windows and phones** (under 640px tall or 480px wide): the sea is a band at the bottom holding only the first step; the number moves into the sky as plain ink type and the rest of the seabed (second step, "Your way up", and on a level page the progress and doors) moves into the sky.

## Sub-features

- `dashboard-hero` reads "Good evening · 42 days in a row" (no streak part at 0), then "reviews wait for you." in the sky and the Grammar Point Reviews due as the `h1` on the surface (read as "18 reviews due"; the wet copy is `aria-hidden`). The number is Reviews due and nothing else: Unread Batch Texts and any Kanji or Word Reviews left in the log never count. With nothing due the number is 0, the line reads "No Reviews are due." and the line under it says when the next Reviews come due ("Your next Reviews come due in 5 hours.", or "Learn a batch and its Reviews will come due here." when nothing is scheduled).
- `dashboard-unread` shows the oldest Unread Batch Text as a link, "Episode 4 waits: Morning tea →" (to `/reading/texts/<id>`), and "+2 more" beside it while more than one waits. It is absent when none waits.
- `dashboard-primary` is the accent button: the first step that applies, in the order "Start Reviews" (`/reviews`, while any Review is due), "Read episode N" (the oldest Unread text), "Learn 5 new" (`/learn`, always applies). The second step that applies is the outline button; with nothing due and nothing Unread, "Learn 5 new" is the only button. The 5 is the Learner's own batch size from Settings.
- `dashboard-go-to`: the "Where to?" button opens the shell's ⌘K menu.
- `dashboard-figures`: the due count animates with NumberFlow.
- `dashboard-mastery` shows N5 to N1, in the seabed, as a stepper with the share of Grammar Points Known, the line filled up to where the Learner is: a level at 90% or more is done, the first below is now, the rest step away; a level with nothing Known past now reads "not started". Each level is a link to its page.
- `dashboard-sea` is the gauge: the front wave's height follows `due` as above (compare the surface at 0, 15 and 30+ due), eased, and flat with `reducedMotion: "reduce"`. The surface never covers the sky's text or the seabed's actions.
- `dashboard-level` is the page at `/level/n4`: "JLPT Level" in small caps and the level's name as the `h1` in the sky, this level's due count on the surface, "Reviews →" as the primary action in the seabed, a list named "Progress" with two rows, Grammar ("62 of 170 Known · 36%" and a line filled that far; a level with no Grammar Point reads "None at N3 yet · Look in the Library", linking to `/browse`) and Texts ("2 read": the Batch Texts finished at that level, never Unread ones; no bar), and a navigation named "Doors at N4" with Reviews ("7 due" or "nothing due"), Learn ("85 not yet Known" or "all Known"), Reading and Placement. There are no Kanji, Words or Listening rows or doors (#344, ADR 0019). Each door's address carries the level, for example `/reviews?level=n4`. An address like `/level/n9` reads "There is no level n9. The levels run from N5 to N1." with "Back to Today".
- `dashboard-api` answers `GET /api/dashboard/today` and `GET /api/dashboard/levels/:level` (`N5` … `N1`) for the logged-in Learner only: 401 without a session, 400 for a level that is not one of the five. The API takes the level in capitals only (`levels/n5` is 400), and any query parameter on either route is 400 with `{ message }`.

## How to get to it (user POV)

- Log in, then open `http://localhost:5173/` or click 今 (Today) in the dock.
- For a level, click it under "Your way up to N1" or in the top line, or open `http://localhost:5173/level/n5`.
- Logged out, `/` shows the shell's welcome instead (see `shell.md`); the widget's "Log in to see your day." is only reached if the session check and the dashboard API disagree.

## Driving it with Playwright

Preconditions:

- Baseline, plus a verified Learner logged in (account slice) and the N5 fixture graph loaded: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`.
- To see non-zero figures the Learner needs Reviews. Until the Learn and Reviews slices exist, add them in `psql` through `progress.reviews`, and say so in the evidence.

- **Empty day.** Open `/`. `verify.sh shot / dashboard/empty`. The number reads 0 under the time-of-day greeting, the line reads "No Reviews are due.", "Learn 5 new" is the only button, and "Your way up to N1" lists N5 first with "0% · 30 items" and N4 to N1 "not started".
- **With Reviews.** After recording passed `srs` Reviews for some N5 Study Items more than a few days ago, reload `/`. The large number is the count of Grammar Point Reviews due, "Start Reviews" is the accent button, and N5's percentage on the stepper moves. Cross-check the count: `psql ... -c "select count(distinct study_item_id) from progress.reviews where learner_id = '<id>'"` is the number of items with a schedule; the due figure is those whose next review time has passed.
- **Streak.** With Reviews on today and the days before it, reload `/`. The small caps line reads "N days in a row" for the number of consecutive days with a Review. A day with only a `lookup` Review does not count.
- **Unread text.** Record a Batch Text for the Learner that is not marked read (`progress` texts and reads tables). Reload `/`: the number does not change, "Episode N waits: <title> →" appears and, with two or more, "+K more". With no Review due, "Read episode N" is the accent button. Mark it read (open it in Reading and scroll to its ending) and the line moves to the next one or goes away.
- **A level.** On `/` click N5 under "Your way up to N1". The address is `/level/n5`, the `h1` reads N5, and with the fixture and no Reviews the Progress list reads "0 of N Known · 0%" for Grammar and "0 read" for Texts. The Reviews door reads "nothing due" and its `href` is `/reviews?level=n5`. Cross-check the counts with `curl -s -b <cookie> http://localhost:5173/api/dashboard/levels/N5`.
- **No such level.** Open `/level/n9`: the alert names n9 (the address is not case-repaired: `/level/N5` is also "no level") and "Back to Today" leads to `/`.
- **Logged out.** In a fresh context open `/`. The page shows the shell's welcome, and `curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/dashboard/today` prints `401`.
- **Spec.** `pnpm exec playwright test --project=learner slices/dashboard/tests` passes.
- **The gauge.** With 0, then about 15, then 35 Grammar Point Reviews due, reload `/`: the surface rests low, sits about half way up, then at the same height as 30 while the number reads 35. On `/level/n5` the same with that level's due count. Resize to 400px wide: the sea becomes a band, the number moves into the sky.
- **Arrival.** Record `/` with Reviews due. The count rolls up from 0 to the due number while the sea rises to its level, then the accent line along "Your way up to N1" draws to the current level and that dot is stamped. With `reducedMotion: "reduce"` the count is the real number from the first frame, the sea is flat and nothing draws.

## Gotchas

- The count starts at 0 only where NumberFlow can animate (CSS `mod()`) and the Learner has not asked for reduced motion. happy-dom claims CSS support it lacks, so `today.test.tsx` runs with reduced motion.
- The doors carry `?level=` but the screens behind them do not filter by it yet (#193). The counts on the doors are for the level all the same.
- The Reading door has no count; the Texts row on the Progress list counts the texts read at that level.
- The streak counts UTC days.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.
