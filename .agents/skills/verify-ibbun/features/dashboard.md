# dashboard

What waits next on Today at `/`, and the way up from N5 to N1 at `/level/n5` to `/level/n1`. Today is the karuta table ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)): the mat is the `reviews` slice's widget in the shell's `home` slot ([reviews.md](reviews.md)), and this slice's `NextUp` stands beside it from the `home-beside` slot, with data from `GET /api/dashboard/today`. The way up lies on the same table and is reached from Cards.

- **Today.** The oldest Unread text and the next Learn batch, as two paper slips under the Sentence (side by side on a phone). When nothing is due the batch is the one action in vermilion, with the story under it.
- **The way up.** One lacquer box per JLPT Level, all five on one page. The address names the level to start at.

## Sub-features

- `dashboard-next-up` is the navigation "Next up". The first link is the oldest Unread Batch Text: "Unread story" and its title ("Read episode 4" without one), to `/reading/texts/<id>`; absent when none waits. The second is "Learn 5 new cards" to `/learn`, sized by the Learner's batch size or what is left of their new cards a day ("Today's new cards are done" when none are left), under "12 days in a row" ("Next batch" for a streak of 0 or 1). The slips step away once a card is taken. On a small or sideways phone only the titles show.
- `dashboard-counts` reports that same number for Learn and the number of Unread texts for Read to the shell's rail.
- `dashboard-not-loaded` reads "Your next text and batch didn't load. Reload to try again." and leaves the mat usable.
- `dashboard-level` is the page at `/level/n4`: the `h1` "Your way up", "Back to your cards" (`/browse`) and `list "JLPT Levels"` with N5 to N1. Each box has its numeral card, "62 of 176 cards Known, 2 stories read" (Batch Texts finished at that level, never Unread ones), a line filled by the share that is Known, and links to Learn and Placement for that level (`/learn?level=n4`). A level where nothing was introduced or read says "Not started"; one with no Grammar Point says "No cards yet" and has no links. The level in the address has `aria-current`, a gold edge on its card, and is scrolled into view. An address like `/level/n9` reads "There is no level n9. The levels run from N5 to N1.".
- `dashboard-api` answers `GET /api/dashboard/today` and `GET /api/dashboard/levels` (all five levels) for the logged-in Learner only: 401 without a session, and any query parameter on either route is 400 with `{ message }`.

## How to get to it (user POV)

- Log in, then open `http://localhost:5173/`.
- For the way up, choose **Cards** in the rail, then **Your way up**. Or open `http://localhost:5173/level/n5`.
- Logged out, `/` shows the shell's welcome instead (see `shell.md`).

## Driving it with Playwright

Preconditions:

- Baseline, plus a verified Learner logged in (account slice) and the N5 fixture graph loaded: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`.
- To see non-zero figures the Learner needs Reviews. Until the Learn and Reviews slices exist, add them in `psql` through `progress.reviews`, and say so in the evidence.

- **Empty day.** Open `/`. `verify.sh shot / dashboard/empty`. The title reads "Today", the mat says "Nothing is due" with when the next come due ("Learn a batch and its Reviews will come due here." when nothing is scheduled), and "Learn 5 new cards" is the action.
- **With Reviews.** After recording passed `srs` Reviews for some N5 Grammar Points more than a few days ago, reload `/`. The title reads "N due" (at most 50, one session), the first Review lies on the mat and the slips are under the Sentence.
- **Streak.** With Reviews on today and the days before it, reload `/`. The Learn slip reads "N days in a row". A day with only a `lookup` Review does not count.
- **Unread text.** Record a Batch Text for the Learner that is not marked read (`progress` texts and reads tables). Reload `/`: its slip appears with its title, and Read on the rail counts every Unread text. Mark it read and the slip moves to the next one or goes away.
- **The way up.** Open `/level/n5`. With the fixture and no Reviews, N5 reads "Not started" and N4 to N1 read "No cards yet". Mark one N5 card in Placement and reload: "1 of 10 cards Known, 0 stories read". Cross-check with `curl -s -b <cookie> http://localhost:5173/api/dashboard/levels`.
- **No such level.** Open `/level/n9`: the alert names n9 (the address is not case-repaired: `/level/N5` is also "no level") and "Back to your cards" leads to `/browse`.
- **Logged out.** In a fresh context open `/`. The page shows the shell's welcome, and `curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/dashboard/today` prints `401`.
- **Spec.** `pnpm exec playwright test --project=learner slices/dashboard/tests` passes.
- **Sizes and looks.** `level.spec.ts` checks the way up at six sizes, in the eight looks and under reduced motion. It also holds the login check back so the rail arrives late, and expects the level in the address to stay in view until the Learner scrolls. With `LEVEL_SHOTS=<folder>` it saves screenshots.

## Gotchas

- `/today` still sends `due`, `nextDue` and `levels`. Today does not show them.
- The streak counts UTC days.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.
