# reviews

The `reviews` slice (`slices/reviews`): the review session. It lists the Grammar Points due in `progress`, asks each through one approved Example as a cloze, re-grades the answer in the API and appends a Review of `kind` `srs`. After the session's Reviews it runs Wrap-Up on every miss, then Ghosts. Grammar Points are the only Study Item that is reviewed (ADR 0019, issue #359): a Word, a Kanji or a Listening Clip is never asked, even when `progress` holds it as due. The screen is a Tide session (ADR 0024, issue #365): the card is in the sky, Check and Next are in the seabed, the number on the surface is the Reviews left, and the dock is hidden.

## Sub-features

- `reviews-due` lists due Grammar Points at `/reviews`, one at a time. `GET /api/reviews/due` returns them with the Learner's `convertRomaji` and `explanations` preferences. A Grammar Point with no approved Example (Suspended) is left out.
- `reviews-rotate` shows a different approved Example on each Review of a Grammar Point (the one after the last in the log, wrapping).
- `reviews-cloze` blanks the target span of the Grammar Point's Example; the Learner types the missing Japanese. It is the only card: one `cloze` facet, no highlight mode.
- `reviews-input` keeps IME text as typed and converts romaji to kana as it is typed when *Convert romaji* is on. When it is off, Latin letters are refused with "switch to Japanese input".
- `reviews-no-undo` treats the first graded submission as final: the field locks and only Next is left. An empty try is not graded and not kept; a try with leftover Latin letters and a try that matches an alternate (its nudge shows) are not graded, are kept in `attempts[]`, and the field clears.
- `reviews-reveal` makes Hint, Translation and Japanese Explanation open on demand without touching the grade; **Show answer** records a fail.
- `reviews-record` appends the Review with `exampleId`, per-facet `rawInput`, `normalisedInput`, `outcome` and `matchedAnswerId`, `attempts[]`, `hintsOpened`, `revealed` and `timeToAnswerMs`. `POST /api/reviews/answer` grades again; a try that is not an answer gets 422 and stores nothing.
- `reviews-wrap-up` asks every Grammar Point missed in the session again, through a different approved Example where one exists, until it is answered right. Only the first (`srs`) answer counts toward Mastery; each re-ask is stored as `kind` `wrap-up`. `GET /api/reviews/wrap-up/:studyItemId?asked=<exampleId>` returns the re-ask prompt. A second `srs` answer for a Grammar Point that is no longer due gets 409. A Wrap-Up for a Word or a Kanji gets 404.
- `reviews-ghosts` re-tests the exact Example missed in an `srs` Review between one hour and two days ago, once per miss, after the Wrap-Up (or alone when nothing is due). `GET /api/reviews/ghosts` lists them; each answer is stored as `kind` `ghost` and never changes the schedule or Mastery.
- `reviews-tide` puts each Review in Tide's zones between low tide 0.36 and high tide 0.56. The sky holds the Wrap-Up or Ghosts heading, the card (the Sentence, its lines and the answer field) and, once graded, the status. The seabed holds one primary action, **Check** and then **Next**, followed by the rest: **Hint**, **Translation**, **Explanation** and **Show answer** before the grade, **Explanation** and **My answer was right** after it. The surface number is the Reviews left and the sea falls with it: every answer in the due Reviews and in Ghosts takes one off as soon as it is graded, and in Wrap-Up only a right answer does (a miss goes back in the queue). A right answer sends a swell along the surface; a miss and **Show answer** do not. The header shows the session's name and "2 / 5" beside it; the session hides the dock. The Ending stands at low tide with its doors in the seabed.
- `reviews-flags` (`slices/reviews/flags`) adds **My answer was right** under a wrong, typed cloze answer (not under a right answer or a Show answer). `POST /api/reviews/flag` with `{studyItemId, exampleId, facet: "cloze"}` (any other facet gets 400) finds the Learner's latest `srs`, `wrap-up` or `ghost` Review of that Example and reads the typed input from the log (never from the request). It queues an `answer flag` entry in Content Approval: `record_id` = the Example, `detail` = `{reviewId, facet, input}`. Flagging the same Review facet again queues nothing new. The Review is not regraded: the log gains no row.

- `reviews-strict-input` parses every request strictly. With a session, `curl` each of these and read `{ "message": ... }`: `GET /api/reviews/due?level=N9`, `?level=n5`, `?level=` and `?level=N5&level=N4` give 400 (the level filter is no longer ignored); any query on `/ghosts` gives 400; `GET /api/reviews/wrap-up/not-an-id` gives 400 (a well-formed unknown id still gives 404); `POST /api/reviews/answer` or `/flag` gives 415 without `content-type: application/json`, 413 over 8 KiB, and 400 for invalid JSON, an unknown key, a missing `kind`, `attempts`, `hintsOpened` or `revealed`, a blank typed input that is not revealed, over-long text, duplicate hints and a `timeToAnswerMs` over a day. **Show answer** with an empty field still records a fail, and an empty try is no longer stored in `attempts[]`.

## How to get to it (user POV)

- Log in, pick **Reviews** in the nav, or open `http://localhost:5173/reviews`.
- A Grammar Point is due after Learn (or Placement, "I know this") and once its interval has passed.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`; the N5 fixture is loaded (`content-graph-fixture.md`) and a Learner is logged in.
- At least one fixture Grammar Point has a passed Review in `progress.reviews` older than its interval. Insert one: `psql "$DATABASE_URL" -c "insert into progress.reviews …"` (copy the columns from a row the app wrote), or pass Learn once the learn slice exists.

- **Cloze.** Open `/reviews`. `shot /reviews reviews/cloze` shows the Sentence with `＿＿＿` and the English translation in a card in the sky, and **Check** as the filled on-accent button in the seabed, with **Hint** and **Show answer** beside it. The answer field and the Sentence are inside `[data-tide=sky]`; **Check** is inside `[data-tide=seabed]`. The header reads "復 Reviews 1 / N" and no `nav[aria-label=Main]` (the dock) is on the page.
- **Romaji.** Type `mizu` into the answer; the field shows `みず`. With the preference off, the field keeps `mizu` and **Check** shows "switch to Japanese input".
- **Not an answer.** Press **Check** with an empty field: the alert reads "type an answer first" and `progress.reviews` gains no row.
- **Number and tide.** With N Reviews due, the surface number (`.tide-dry .review-left`) reads N and the `.tide-front` path is at its highest. Press **Check** on an answer: before pressing **Next** the number reads N−1 and the sea has fallen. A wrong answer takes one off the same way.
- **Swell.** Answer right: a swell runs along the surface (the waves grow, then calm). Answer wrong, or press **Show answer**: the waves keep their size. Under reduced motion the sea is flat and nothing swells.
- **Answer.** Type the right answer and press **Check**: the gap turns into the answer in the success colour (`strong.answer--right`), the status reads "Correct", the field is locked, **Check** in the seabed becomes **Next**, the translation shows under the sentence even with the English toggle off, an **Explanation** button opens the Japanese Explanation and then goes, and `select kind, passed, detail->>'exampleId' from progress.reviews order by seq desc limit 1` shows `srs | t | <example id>`.
- **Show answer.** On the next Review press **Show answer**: the gap turns into the answer in the error colour (`strong.answer--miss`) and the new row has `passed = f` and `detail->>'revealed' = 'true'`.
- **Wrap-Up.** Due Review: type a wrong answer and press **Check**, then **Next**. A **Wrap-Up** heading appears in the sky with a different Example, and the surface number is the misses left to get right (no "to get right" line). Answer it wrong: the number stays. **Next**: it comes back with the Example after that. Answer right: the number drops by one. **Next**: "Session complete." with the count and the doors (see **Ending**). The log shows `srs | f`, `wrap-up | f`, `wrap-up | t` for the Study Item, and the two `wrap-up` rows leave the schedule alone (`GET /api/reviews/due` still reflects only the `srs` miss).
- **Ghosts.** Backdate a miss: `update progress.reviews set at = at - interval '2 hours' where kind = 'srs' and not passed` (use the table's real time column), then open `/reviews` with nothing else due. A **Ghosts** heading shows the missed Example exactly; answering it writes a row with `kind = 'ghost'`, and reloading `/reviews` no longer shows it.
- **Flag.** Give a wrong answer, press **My answer was right**: the status reads "Thanks, we will check your answer. This Review stays as graded.", `select reason, record_id, detail from content_graph.queue_entry where reason = 'answer flag' and not resolved` shows the Example and `{reviewId, facet, input}` with the wrong input, `progress.reviews` has no new row, and that Review's `passed` is still `f`. Posting the same flag again with `curl` leaves one entry. Supervisor view: the entry is listed at `/admin/content-approval` under `answer flag`.
- **Ending, after a session.** The sea stands at low tide with no number on it. After the last step the heading reads "Session complete." in the sky, one line gives the count ("2 done, 1 right", scheduled Reviews only), and the `Where next` navigation holds the doors in the seabed, printed on the sea in on-accent with a line under each. Check they read in all five looks, light and dark (Settings → Appearance). With a failed Review in the session they are **Cram the Lapses** (`/cram?items=<the failed Study Item ids>`), **Learn** and **Reading**. With none they are **Learn** and **Reading**. Clicking the Cram door starts practice on exactly those items.
- **Ending, nothing due.** With nothing due and no Ghosts, the heading reads "No Reviews are due.", one line reads "Clear until 16:40" (the next due time in local time, with the day when it is not today, absent when nothing is scheduled), and the doors are **Learn** and **Reading**. `GET /api/reviews/due` carries the same moment as `nextDue`. The words "Come back later" appear nowhere.
- **Short window.** At 1440×600 and at 390×844 the sea is a band at the bottom holding only **Check** (then **Next**); the number moves to the top of the sky as plain ink type, and **Hint**, **Show answer** (then **Explanation**, **My answer was right**) move into the sky under the card. The Ending's doors sit in the band in one row, names only.
- **Spec.** `pnpm exec playwright test --project=learner slices/reviews` passes once the `learner` project exists.
- **One level.** With Reviews due at N5, open `/reviews?level=n4`: the screen says no Reviews are due (`GET /api/reviews/due?level=N4` is empty). Click **N5** in the "Level filter": the session starts again with the N5 Reviews. Ghosts are not filtered.

## Gotchas

- A Ghost appears only one hour or more after the miss, so a Review missed seconds ago raises Wrap-Up but no Ghost until backdated.
- A Grammar Point with a single approved Example is re-asked through that same Example in Wrap-Up.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.
- A cloze shows the answer only in the gap, coloured by how the Review went.
- **Check** sits in the seabed, outside the card's form, and submits it through the form's id. Enter in the field still checks once, and Enter after the grade is **Next**.
- While Wrap-Up or Ghosts load their next card, the screen briefly holds still water.
- A Word or a Kanji that `progress` still holds as due is left out of `/due` and never asked, so it does not show in the session count.

## Keys

- The first answer field has the cursor on every card. **Enter** is Check, and after the grade **Enter** is Next.
- A key never runs while the Learner types in a field (Enter excepted), while a dialog is open, or with Ctrl, Alt or ⌘ held. Each key shows as a small `kbd` mark on its button, hidden on touch screens, and the button carries `aria-keyshortcuts`.
- Check: open `/reviews`, type an answer, press Enter twice. The next Review shows with the cursor in its field, with no click.
