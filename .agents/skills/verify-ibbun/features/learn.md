# learn

The `learn` slice (`slices/learn`): the start page with its level chooser, a batch of New Grammar Points, a card with two sides for each, the quiz that must be answered fully correct, the Batch Text that opens straight after the quiz, and the Tally that ends the batch. Grammar Points are the only thing Learn teaches (ADR 0019): there is no Kanji, Word or Listening Clip lesson. Learn has no daily limit: a Learner takes as many batches as they like. Passing the quiz appends a Review of `kind` `learn` per item, so the items go into Reviews. **Mark as Known** appends a `manual` Review with `source` `learn-skip`.

## Sub-features

- `learn-source` is the one chooser on the start page at `/learn`: a **Level** radio group (N5 to N1, Unlevelled), with no type to choose. Learn draws from one level at a time. A change saves at once through `PUT /api/learn/levels` (`{levels: ["N4"]}`) and loads the batch again. The chooser opens on the Learner's first Active Level, or N5 when none is saved. `PUT /api/learn/tracks` no longer exists.
- `learn-start` shows the batch before it starts under **Next up**: one ruled line of the Grammar Points, each its title and nothing else (no meaning). **Start** begins it. An empty batch reads "Nothing new is left at this level. Choose another level above, or keep what you learned fresh." with the link **Start Reviews** to `/reviews`.
- `learn-batch` takes the batch from `learning-path.next()`: the Learner's `batchSize`, every time. Nothing limits how many a day. Pulled-in dependencies come on top. `GET /api/learn/batch` returns it, each item with its lesson and its quiz question; every lesson has the keys `studyItemId`, `title`, `meaning`, `formation`, `casualForms`, `notes`, `japaneseExplanation` and `example`, and nothing else.
- `learn-lesson` teaches one Grammar Point at a time on a card with two sides, and it is the only lesson layout. The session header counts "2 / 5" against the batch's fixed size. The front shows the title alone with **Not yet** and **I know this**. Either turns the card in place, centred: the meaning, then **Formation**, **Casual form** (only when the Grammar Point has a casual form) and **Notes** (only when it has some), the Japanese Explanation and one Example with its translation. **Next** (**Start quiz** on the last) moves on; **Mark as Known** keeps the item out of the quiz. The answer on the front changes nothing by itself.
- `learn-quiz` asks each Grammar Point through its first approved Example as a cloze, with one answer field named "Answer". The Learner's try is graded in the browser with `grade()`. After **Check** the result sits under a rule: a miss shows the answer and is asked again later; the quiz ends when every item has been answered right. The same try rules as Reviews apply: an empty try, leftover Latin letters or an alternate's nudge are not graded and are kept as `attempts`.
- `learn-record` sends the correct answers to `POST /api/learn/complete`. The API grades them again from the stored answer data, and stores nothing unless every answer passes (422). Then it appends one `learn` Review per item with `exampleId`, the `cloze` facet's input and outcome, `attempts[]` and `timeToAnswerMs`. The Reviews are written before the Batch Text opens, so reading never gates them.
- `learn-skip` records **Mark as Known** through `POST /api/learn/skip` and keeps the item out of the quiz. The item keeps its place in the count and is listed as "Known" on the Tally. A Word or Kanji ID is refused with a 404.
- `learn-batch-text` asks for the batch's Batch Text when **Start** is pressed (and when a Learn now batch loads): `POST /api/learn/batch-text` with the batch's Study Item IDs enqueues `batch-text.generate` (level = the batch's hardest, Unlevelled hardest of all) and answers `{enqueued}`. It enqueues nothing, and answers `{enqueued:false}`, when the Learner already has 5 Batch Texts in the last 24 h or this batch already has its text.
- `learn-reading` is the reading screen. **It opens by itself straight after the quiz passes**, when a text was requested and at least one item was learned; there is no "Read the story" button. It asks `GET /api/learn/batch-text?ids=` every second for up to 20 s. While the passage is not approved the screen reads "Preparing your story…"; after 20 s "Your story is still being prepared. It waits for you on Today and in Reading." with a link to `/reading`. Once approved it shows the Sentences: batch Words bold and underlined (`data-highlight="batch"`), earlier Words dotted-underlined (`data-highlight="earlier"`), furigana by the Learner's `furigana` setting, each translation hidden behind **Show translation**. Tapping a Word shows a lookup (`POST /api/learn/lookups`). The ready status carries the text's `textId`.
- `learn-text-read` ends the reading. **Done** (only offered once the text is shown) sends `POST /api/learn/batch-text/read` with `{textId}`, which marks the Batch Text read, then shows the Tally. **Skip reading**, offered always, shows the Tally and sends nothing, so the text stays **Unread**. A late text is Unread too. A `textId` that is not the Learner's Batch Text is a 404, a malformed body a 400. Reading never writes a Review.
- `learn-tally` ends every batch, Learn now included: a large "N learned", the batch's Grammar Points each marked "Learned" or "Known", **Keep going** (the next batch, enabled once it is loaded; with nothing left it opens the start page) and **Done for now** to Today.
- `learn-now` (`slices/learn/learn-now`) opens `/learn?now=<study item id>`, which is where Browse's **Learn now** button goes. `GET /api/learn/now/:id` returns the Grammar Point and its pulled-in dependencies from `learning-path.forItem()` as a batch, locked or not. The same cards, quiz, **Batch Text** and Tally run, so a Learn now batch has a Batch Text like any other; the screen sends `now: true` to `/complete` and `/skip`, so the Reviews carry `detail.source = 'learn-now'`. The item is introduced, so the Learning Path skips it later. A Word or Kanji, or an item with nothing to teach by, is a 404 and a `State` under 新, "This item cannot be taught yet", with **Learn something else** to `/learn`. A failed load, on Learn or Learn now, is an alert "Not loaded · Learn did not load" with the server's message and **Try again**, which loads again.

## How to get to it (user POV)

- Log in, pick **Learn** in the nav, or open `http://localhost:5173/learn`. The Today screen's **Learn 5 new** button goes there too.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`; the N5 fixture is loaded (`content-graph-fixture.md`) and a verified Learner is logged in (`account.md`).
- For a clean run use a Learner with no Reviews.

- **Start page.** Open `/learn`. `shot /learn learn/start` shows **Level** on N5, no checkboxes, the **Next up** line of Grammar Point titles and **Start**. No line about today. Pick **N4**: the cards are N4's, and `GET /api/learn/state` answers `{"activeLevels":["N4"],"batchSize":5}`.
- **Lesson.** Press **Start**. The header reads "1 / N" beside the screen's name. The card shows the Grammar Point's title alone. Press **Not yet**: the card turns in place and shows the meaning, **Formation**, **Casual form** when it has one, the Example and its translation. No Kanji or Word layout ever appears (no Strokes, On'yomi, reading or Part of speech). **Next** moves on; the last card offers **Start quiz**.
- **Quiz miss.** Answer a question wrong and press **Check**. The status reads "Not quite" with the accepted answer; press **Next**. The "N left" count does not drop and the same question comes round again. Nothing is in `progress.reviews` yet.
- **Quiz pass.** Answer every question right. Check: `psql "$DATABASE_URL" -c "select kind, passed, detail->>'exampleId' from progress.reviews where learner_id = '<id>' order by seq"` shows one `learn | t | <example id>` row per item. Open `/reviews` after the first interval and the items are due.
- **Batch Text opens straight after the quiz.** With a worker, `content-generation`, `content-approval` and an LLM key running, pass a quiz: the **Reading** screen appears at once, "Preparing your story…" and then the story, with no button pressed and before the Tally. Check that the Reviews above are already in `progress.reviews` while it is open.
- **Done marks it read.** Press **Done**: the Tally shows and `psql "$DATABASE_URL" -c "select t.id, r.at as read_at from progress.texts t left join progress.text_reads r on r.text_id = t.id where t.learner_id = '<id>' and t.kind = 'batch' order by t.seq"` shows a `read_at` for that text.
- **Skip leaves it Unread.** On another batch press **Skip reading**: the Tally shows and the same query shows a null `read_at` for that text, so it is Unread and waits on Today and in Reading. `progress.reviews` is the same as without reading. `curl -s -X POST -b <cookie> -H 'content-type: application/json' -d '{"textId":"00000000-0000-4000-8000-000000000999"}' http://localhost:3000/api/learn/batch-text/read` prints a 404.
- **Late text.** Stop the worker, pass a quiz and wait 20 s: "Your story is still being prepared. It waits for you on Today and in Reading." There is no **Done**, only **Skip reading**, and the text is Unread.
- **Keep going.** On the Tally press **Keep going**: the next batch starts at "1 / N". Do it three times in a row. Each batch is full; no screen mentions a limit.
- **Mark as Known.** Turn a card and press **Mark as Known**. The count moves on, the quiz does not ask the item, the Tally lists it as "Known", and a `manual | t` row with `detail->>'source' = 'learn-skip'` appears.
- **Forged pass.** `curl -s -X POST -b <session cookie> -H 'content-type: application/json' -d '{"answers":[{"studyItemId":"<id>","exampleId":"<example>","facets":[{"facet":"cloze","input":"zzz"}]}]}' http://localhost:3000/api/learn/complete` prints a 422 message and `progress.reviews` gains no row.
- **Learn now.** Open a locked Grammar Point in Browse (`/browse`) and press **Learn now**; the URL is `/learn?now=<id>` and the header reads "1 / N" with no start page. Pass the quiz: the Batch Text opens as above, then the Tally. Check: `psql "$DATABASE_URL" -c "select kind, passed, detail->>'source' from progress.reviews where learner_id = '<id>' order by seq"` shows `learn | t | learn-now` rows. `curl -s -b <cookie> http://localhost:3000/api/learn/now/<id>` returns the batch (404 for an unknown id or a Word or Kanji id, 400 for a malformed one).
- **Batch Text hand-off.** Start a batch with the worker stopped and read the queue: `aws sqs receive-message --endpoint-url http://localhost:9324 --queue-url "$JOBS_QUEUE_URL" --visibility-timeout 0` shows one `batch-text.generate` message with the batch's `itemIds`. Start a sixth batch within 24 h: no new job and no Reading screen after the quiz.
- **Spec.** `pnpm exec playwright test --project=learner slices/learn/tests` passes.
- **One level.** Open `/learn?level=n4`. The header shows the `navigation` "Level filter" with **N4** current. The batch holds only N4 items (`GET /api/learn/batch?level=N4`), even while N5 is unfinished. Click **All**: the address loses `?level=` and the batch is the usual one.

## Gone (check it stays gone)

- `GET /api/learn/batch` never returns a `clip` item, and `POST /api/learn/clip/answer` is a 404.
- No lesson has `reading`, `meanings`, `details` or a `type` key; no quiz question has a `mode`, a `reading` facet or a `meaning` facet.
- `/learn` shows no **Kanji**, **Words** or **Grammar** type switch.

## Gotchas

- The reading screen needs a running worker with `content-generation` and `content-approval` plus an LLM key to produce a text; without them it always ends on the "still being prepared" note, which is the expected degraded path.
- In showcase mode (`SHOWCASE=1`) no text is queued, so the Reading screen never opens and the Tally says Batch Texts are off.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.
- The batch is not stored. Reloading `/learn` before the quiz is passed returns the same items, because nothing is introduced until the quiz passes or **Mark as Known** is pressed.
- Learn now Reviews are `learn` Reviews with `source: learn-now`. Reviews and the Learning Path treat the item as introduced.
- `learner.preferences.daily_budget` is still a column, nullable and unread. Nothing writes it.
- Lookups are still Word lookups that log nothing from Learn; Grammar Point lookups and the Today and Reading side of Unread texts belong to other slices.

## Keys

- Lesson: **1** is Not yet, **2** is I know this, **Enter** is Next or Start quiz. Quiz: the answer field has the cursor, **Enter** is Check and then Next. **Enter** is also Start on the start page and Keep going on the Tally.
- A key never runs while the Learner types in a field (Enter excepted), while a dialog is open, or with Ctrl, Alt or ⌘ held. Each key shows as a small `kbd` mark on its button, hidden on touch screens, and the button carries `aria-keyshortcuts`.
- Check: on a lesson card press 2, then Enter; the next card shows. In the quiz type the answer, press Enter twice; the next question shows with the cursor in its field.
