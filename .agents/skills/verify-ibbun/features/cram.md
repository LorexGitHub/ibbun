# cram

Cram lets a Learner choose Grammar Points, including ones still Locked, and practise them one Example at a time, on the karuta table ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)). A practice looks and moves like Reviews. Answers are logged as `cram` Reviews, so Mastery, the schedule and statistics stay exactly as they were. Screens: `/cram` (the shelf, with the rail, part of Cards) and `/cram/practice` (a session, with **Done** and no rail). API: `/api/cram`.

## Sub-features

- `cram-choose` is the shelf: the list "Cards to choose", one pressed or unpressed button per Grammar Point (never Words or Kanji), Locked or not, with its card and its meaning in short (the translations quoted in it, else without "Used to express"), cut after two lines; the whole of it is the `title`. Above it are the **JLPT Level** buttons, the **Search** field (every level, while typing; the level buttons go meanwhile), the **Mastery** chooser, **Choose all** and **Clear**. The level starts at the one in the address (`/cram?level=n3`).
- `cram-panel` is the panel at the bottom: the last eight chosen cards (three on a narrow phone), "n chosen" or "Nothing chosen yet", and **Practise** (Enter). A pressed card lifts on the shelf and a copy flies into the panel. What is chosen stays chosen while the shelf changes.
- `cram-practise` asks each chosen card once: "n to take", a line of what is done, the Sentence with a gap, its translation, and up to eight cards on the mat (dealt by the server, the same ones all day). A right card flies into the gap. A miss shakes, and the right card is raised. **Hint**, **Cards down** (type instead; stays for the rest of the practice) and **Show answer** (a miss) are under it. Every Mastery is tapped by default. The next question is loaded one ahead.
- `cram-end` reads "Practice over", "n of m right first time.", with up to five cards in a fan, the missed ones first, then **Choose more** (Enter; the practised cards are still chosen) and **Back to Today**. Cards without an Example are named, three at most: "No Sentence to practise yet for A, B, C and 2 more." (cards from a link without a known pattern are only counted: "for 2 cards."). When none had one, the heading is **Nothing to practise** and the button **Choose others**.
- `cram-log` stores each graded answer as a `cram` Review with its facets, attempts, hints, time and whether it was tapped or typed, and nothing else.
- `cram-untouched` leaves Mastery, Known, Introduced and due dates unchanged.

## How to get to it (user POV)

- Log in, open **Cards** on the rail, then click **Cram**, or open `http://localhost:5173/cram`.
- From the end of a review session with a failed Review, click **Cram the Lapses**, or **Cram this** on a card's page. It opens `/cram?items=<id>,<id>`, which goes on to `/cram/practice?items=…`: practice starts on those cards with no shelf.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.
- The N5 fixture is loaded (`DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`).
- A verified Learner is logged in (account slice) with no Reviews.

- **Choose.** Open `/cram`. The shelf holds the N5 fixture's 10 Grammar Points and **Practise** is disabled. Press a card: it lifts, a copy flies into the panel and the status reads `1 chosen`. Press it again: `Nothing chosen yet`. **Choose all** reads `10 chosen`.
- **Grammar Points only.** Searching `mountain` reads `No card matches “mountain”.` `GET /api/cram/items/<a Word id>/question` answers 404.
- **Locked items.** Pick a Grammar Point the Learner never learned. It is on the shelf and can be practised.
- **Practise.** Click **Practise**. The rail goes, **Done** is at the top, and the count reads `10 to take`. Take a card: `Right.` or `It was ….` shows with the meaning. **Next** sweeps the cards away and the count reads `9 to take`.
- **Typing.** Click **Cards down**: the cards turn over and the field has the cursor. Type `q` and click **Check**: a message appears and nothing is saved. Type the answer: `Right.`
- **Show answer.** Click **Show answer**: `It was ….`, and the right card is raised.
- **From a link.** Open `/cram?items=<a Study Item id>`: practice starts at `1 to take`. Any segment that is not a Study Item id (a trailing comma, an empty segment, a repeated `items` key, more than 100 ids) rejects the whole link: the shelf shows with an alert and nothing is practised.
- **Finish.** After the last card, `x of N right first time.` shows. **Choose more** goes back to the shelf with the cards still chosen.
- **Rail.** On `/cram` the rail marks **Cards**. Cards to Cram and back has no paper doors.
- **Stored value.** `docker compose -p ibbun-verify exec postgres psql -U ibbun -c "select kind, passed from progress.review order by at"` lists only `cram` rows for the answers given (check the table name with `\dt progress.*`).
- **Mastery untouched.** The Learner's dashboard (or `psql` count of rows whose kind is `srs`, `manual` or `learn`) shows no change.
- **Strict input.** Each of these answers 400 `{ message }`: `GET /api/cram/items?level=N5&type=kanji`, `?q=`, `?q=%20`, `?q=a&q=b`, `?level=n5`, `/items/<id>/question?after=nope`; `?after=<unknown uuid>` answers 404. `POST /api/cram/answers` answers 415 without `application/json`, 413 over 16 KiB, and 400 for unknown keys, a missing `attempts`, `hintsOpened` or `revealed`, a blank answer (unless revealed or a card is taken), a `taken` card together with a typed answer or a reveal, a blank attempt, or any list or string over its bound. A `taken` id that is no Grammar Point answers 404.
- **Slice specs.** `env -u CI pnpm exec playwright test --project=learner slices/cram/tests` passes. `table.spec.ts` checks the six sizes, the eight looks, both flights and reduced motion; `CRAM_SHOTS=<folder>` keeps its screenshots.

## Gotchas

- A Grammar Point with no approved Example is skipped and named at the end. A link such as `/cram?items=<id>` for a Word or Kanji id is practised as no Example (the API answers 404 to its question).

## Keys

- **Enter** is Practise, Check, Next and Choose more, whichever is on screen. With the cards down the answer field has the cursor. Show answer has no key.
- A key never runs while the Learner types in a field (Enter excepted), while a dialog is open, or with Ctrl, Alt or ⌘ held. Each key shows as a small `kbd` mark on its button, hidden on touch screens, and the button carries `aria-keyshortcuts`.
