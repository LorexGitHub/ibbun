# dashboard

What waits next on Today at `/`, and every JLPT Level's own page at `/level/n5` to `/level/n1`. Today is the karuta table ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)): the mat is the `reviews` slice's widget in the shell's `home` slot ([reviews.md](reviews.md)), and this slice's `NextUp` stands beside it from the `home-beside` slot, with data from `GET /api/dashboard/today`. The Level page is still in Tide's zones ([ADR 0024](../../../../docs/adr/0024-tide-visual-design.md)).

- **Today.** The oldest Unread text and the next Learn batch, as two paper slips beside the mat. When nothing is due they are the actions in the panel, the first in vermilion.
- **The Level page's sea** follows that level's Grammar Points due on a 0–30 gauge between low tide (0.36) and high tide (0.66), and its number is that count with "due" after it. Above 30 the water stops rising and the number still shows the real count.
- **The Level page on short windows and phones** (under 640px tall or 480px wide): the sea is a band at the bottom holding only the first step; the number, the progress and the doors move into the sky.

## Sub-features

- `dashboard-next-up` is the navigation "Next up". The first link is the oldest Unread Batch Text: "Episode 4, written for you", its title ("Read episode 4" without one) and its first Sentence, to `/reading/texts/<id>`; absent when none waits. The second is "Learn 5 new" to `/learn`, sized by the Learner's batch size, under "12 days in a row" ("Next batch" for a streak of 0 or 1). The slips step away once a card is taken. On a phone up to 600px high they are hidden while a Review is due, and the counts on the bar stay.
- `dashboard-counts` reports the batch size for Learn and the number of Unread texts for Read to the shell's rail.
- `dashboard-not-loaded` reads "Your next text and batch didn't load. Reload to try again." and leaves the mat usable.
- `dashboard-sea` is the Level page's gauge: the front wave's height follows `due` as above, eased, and flat with `reducedMotion: "reduce"`.
- `dashboard-level` is the page at `/level/n4`: "JLPT Level" in small caps and the level's name as the `h1` in the sky, this level's due count on the surface, "Reviews →" as the primary action in the seabed, a list named "Progress" with two rows, Grammar ("62 of 170 Known · 36%" and a line filled that far; a level with no Grammar Point reads "None at N3 yet · Look in the Library", linking to `/browse`) and Texts ("2 read": the Batch Texts finished at that level, never Unread ones; no bar), and a navigation named "Doors at N4" with Reviews ("7 due" or "nothing due"), Learn ("85 not yet Known" or "all Known"), Reading and Placement. There are no Kanji, Words or Listening rows or doors (#344, ADR 0019). Each door's address carries the level, for example `/reviews?level=n4`. An address like `/level/n9` reads "There is no level n9. The levels run from N5 to N1." with "Back to Today".
- `dashboard-api` answers `GET /api/dashboard/today` and `GET /api/dashboard/levels/:level` (`N5` … `N1`) for the logged-in Learner only: 401 without a session, 400 for a level that is not one of the five. The API takes the level in capitals only (`levels/n5` is 400), and any query parameter on either route is 400 with `{ message }`.

## How to get to it (user POV)

- Log in, then open `http://localhost:5173/`.
- For a level, click it in the top line of a screen that is not a session, pick it in "Where to?", or open `http://localhost:5173/level/n5`.
- Logged out, `/` shows the shell's welcome instead (see `shell.md`).

## Driving it with Playwright

Preconditions:

- Baseline, plus a verified Learner logged in (account slice) and the N5 fixture graph loaded: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`.
- To see non-zero figures the Learner needs Reviews. Until the Learn and Reviews slices exist, add them in `psql` through `progress.reviews`, and say so in the evidence.

- **Empty day.** Open `/`. `verify.sh shot / dashboard/empty`. The title reads "Today", the reading card says "No Reviews are due." with when the next come due ("Learn a batch and its Reviews will come due here." when nothing is scheduled), the mat is bare, and "Learn 5 new" is the action in the panel.
- **With Reviews.** After recording passed `srs` Reviews for some N5 Grammar Points more than a few days ago, reload `/`. The title reads "N cards to take" (at most 50, one session), the first Review lies on the mat and the slips are beside it.
- **Streak.** With Reviews on today and the days before it, reload `/`. The Learn slip reads "N days in a row". A day with only a `lookup` Review does not count.
- **Unread text.** Record a Batch Text for the Learner that is not marked read (`progress` texts and reads tables). Reload `/`: its slip appears with title and first Sentence, and Read on the rail counts every Unread text. Mark it read and the slip moves to the next one or goes away.
- **A level.** Open `/level/n5`. The `h1` reads N5, and with the fixture and no Reviews the Progress list reads "0 of N Known · 0%" for Grammar and "0 read" for Texts. The Reviews door reads "nothing due" and its `href` is `/reviews?level=n5`. Cross-check the counts with `curl -s -b <cookie> http://localhost:5173/api/dashboard/levels/N5`.
- **No such level.** Open `/level/n9`: the alert names n9 (the address is not case-repaired: `/level/N5` is also "no level") and "Back to Today" leads to `/`.
- **Logged out.** In a fresh context open `/`. The page shows the shell's welcome, and `curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/dashboard/today` prints `401`.
- **Spec.** `pnpm exec playwright test --project=learner slices/dashboard/tests` passes.
- **The gauge.** On `/level/n5` with 0, then about 15, then 35 of its Grammar Points due: the surface rests low, sits about half way up, then at the same height as 30 while the number reads 35. Resize to 400px wide: the sea becomes a band, the number moves into the sky.

## Gotchas

- `/today` still sends `due`, `nextDue` and `levels`. Today does not show them; the way up through the levels is meant for the Cards screen.
- The doors carry `?level=` but the screens behind them do not filter by it yet (#193). The counts on the doors are for the level all the same.
- The Reading door has no count; the Texts row on the Progress list counts the texts read at that level.
- The streak counts UTC days.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.
