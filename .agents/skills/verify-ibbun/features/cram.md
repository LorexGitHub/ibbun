# cram

Cram lets a Learner choose Grammar Points, including ones still Locked, and practise them one Example at a time. It runs on still water (凪, [ADR 0024](../../../../docs/adr/0024-tide-visual-design.md)): no number sets the tide, because nothing here changes Mastery. Answers are graded by `grade()` and logged as `cram` Reviews, so Mastery, the schedule and statistics stay exactly as they were. Screen: `/cram`. API: `/api/cram`.

## Sub-features

- `cram-choose` is a picker with a basket. One joined row holds two choosers (**Level**, **Mastery**) and the **Search** field. There is no Type chooser. A chooser lists again at once; the search looks through every level on Enter. The list "Study Items" is its own scrolling window (`.cram-list`, fixed height) of a level's Grammar Points (never Words or Kanji), Locked or not, each with a tick box and the Learner's Mastery (New for anything not yet taught). The level starts at the one in the address (`/cram?level=n3`) and follows the header's level filter.
- `cram-basket` is the `complementary` landmark "Basket" on the right: the count, each chosen item with a **Remove** button, **Practise n items** and **Clear**. It keeps its items while the list changes. **Choose all shown** adds the whole list. A search or level with no result reads "Nothing matches. Try another level, Mastery or search word, or look it up in the Library." with the link **Open the Library** to `/browse`.
- `cram-practise` asks each chosen item once, blanking the target, with a hint on request, retries for Latin letters and alternates, and Show answer as a fail. It ends on a centred result: the score large ("7 / 9"), "Practice over", the heading **Done**, "n of m right. Mastery and statistics are unchanged.", any "No Example to practise yet for …" and the accent **Choose more** (Enter). When no chosen item had an Example it says **Nothing to practise** instead of "0 of 0 right", with **Choose others**.
- `cram-log` stores each graded answer as a `cram` Review with its facets, attempts, hints and time, and nothing else.
- `cram-untouched` leaves Mastery, Known, Introduced and due dates unchanged.

## How to get to it (user POV)

- Log in, then click **Cram** in the nav, or open `http://localhost:5173/cram`.
- From the end of a review session with a failed Review, click **Cram the Lapses**. It opens `/cram?items=<id>,<id>` and practice starts on those Study Items with no chooser.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.
- The N5 fixture is loaded (`DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`).
- A verified Learner is logged in (account slice) with no Reviews.

- **Choose.** Open `/cram`. `verify.sh shot /cram cram/choose`. The aria snapshot lists a `Study Items` list with checkboxes and a disabled `Practise 0 items` button. Click `Choose all shown`; the button reads `Practise 10 items` (the N5 fixture's Grammar Points) or the count of the filtered list.
- **Grammar Points only.** The list holds Grammar Points such as 〜です and no Kanji or Words; there is no `Type` chooser. Searching `mountain` lists nothing. `GET /api/cram/items/<a Word id>/question` answers 404.
- **Still water.** `document.querySelectorAll("svg.tide-sea").length` is 1 on `/cram`, and the `.tide-front` path sits at the same low level as on `/browse` and `/settings` (it does not move with practice). Answering right or wrong changes no level.
- **Locked items.** Pick a Grammar Point the Learner never learned. It is listed and practisable.
- **Practise.** Click `Practise N items`. `1 of N` appears with a sentence containing `＿＿＿`. Type the answer in the textbox, click `Check`; `Right.` or `Not quite.` shows. Click `Next`; `2 of N` appears.
- **Retry.** Type `q` and click `Check`: a message appears and nothing is saved.
- **Show answer.** Click `Show answer`: `Not quite.` and `Answer: …`.
- **From a link.** Open `/cram?items=<a Study Item id>`: `1 of 1` shows at once and no `Practise` button. Any segment that is not a Study Item id (a trailing comma, an empty segment, a repeated `items` key, more than 100 ids) rejects the whole link: the chooser shows with an alert and nothing is practised. After **Choose more** the chooser shows.
- **Finish.** After the last item, `x of N right. Mastery and statistics are unchanged.` shows.
- **Stored value.** `docker compose -p ibbun-verify exec postgres psql -U ibbun -c "select kind, passed from progress.review order by at"` lists only `cram` rows for the answers given (check the table name with `\dt progress.*`).
- **Mastery untouched.** The Learner's dashboard (or `psql` count of rows whose kind is `srs`, `manual` or `learn`) shows no change.
- **Strict input.** Each of these answers 400 `{ message }`: `GET /api/cram/items?level=N5&type=kanji`, `?q=`, `?q=%20`, `?q=a&q=b`, `?level=n5`, `/items/<id>/question?after=nope`; `?after=<unknown uuid>` answers 404. `POST /api/cram/answers` answers 415 without `application/json`, 413 over 16 KiB, and 400 for unknown keys, a missing `attempts`, `hintsOpened` or `revealed`, a blank answer (unless revealed), a blank attempt, or any list or string over its bound.
- **Slice spec.** `env -u CI pnpm exec playwright test --project=learner slices/cram/tests` passes.

## Gotchas

- A Grammar Point with no approved Example is skipped and named at the end. A link such as `/cram?items=<id>` for a Word or Kanji id is practised as no Example (the API answers 404 to its question).

## Keys

- The first answer field has the cursor. **Enter** is Check, then Next, and Choose more on the summary. Show answer has no key.
- A key never runs while the Learner types in a field (Enter excepted), while a dialog is open, or with Ctrl, Alt or ⌘ held. Each key shows as a small `kbd` mark on its button, hidden on touch screens, and the button carries `aria-keyshortcuts`.
