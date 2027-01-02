# browse

Where a logged-in Learner reads about Grammar Points without studying them. `/browse`, **Cards** in the rail, is a box of cards: one JLPT Level's Grammar Points sorted by the Learner's Mastery, or the results of a search. A point opens at its own page, `/browse/items/<study item id>`. It holds Grammar Points only ([ADR 0019](../../../../docs/adr/0019-grammar-points-are-the-only-study-item.md)): Kanji and Words are dictionary data, so there are no Kanji or Word pages, no Track tabs and no Words dictionary. Both screens lie on the karuta table ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)) with the rail; a page's actions are in the panel at the bottom. A point the Learning Path has not reached shows a **Locked** badge, and one not yet introduced offers **Learn now**, a link to Learn. No position numbers appear anywhere. Locked points can always be read here.

## Sub-features

- `browse-list` is headed **Your cards**. The tab row **JLPT Level** (N5 to N1) picks the level, and a line counts it ("10 Grammar Points at N5."). The cards lie in up to four lists, each with its count and left out when empty: **Learning** (Relearning too), **Young** and **Mature** stand in the lacquer box; **New, still face down** lies under it with only the pattern printed below each back (issue #654). The English meaning is on the point's page, and in short, at most two lines, in search results. Every card is a link to the point's page, named by its pattern and Mastery. The level starts at the one in the address (`/browse?level=n3`), else N5. A level with no points reads "No Grammar Points at N1 yet. Pick another level above."
- `browse-ways` is the `navigation` landmark "From your cards": **Your way up** (`/level/<level shown>`), **Cram** and **Placement**.
- `browse-flight`: the pressed card flies to its page, turning over if it was face down, and is there while the page still loads. **Back to your cards** flies it back. None of it moves under `prefers-reduced-motion: reduce`.
- `browse-search` searches on the server across every level as soon as something is typed, by pattern, form or meaning. The level tabs go away, the cards become one list `Search results`, each with its level and Mastery ("N5, New" or "Unlevelled, Young"), and the count line reads `3 Grammar Points match "marker".` Nothing found reads `No Grammar Point matches "zzzz".` with the button **Clear the search**, which returns to the level's list. A blank search is no search.
- `browse-page` shows the card, the pattern as the heading, the level and the Learner's Mastery as pills, then the meaning, **Forms** (each with its register), **Formation**, **Register**, the Japanese Explanation and notes when they exist, **Sentences with this card** (each a reading card with its translation and inline credit) and **Related grammar** (links to other Grammar Points, with how they compare). A part with nothing to show is left out.
- `browse-met` leaves room under the Sentences for the widget slot `item-texts`, which `reading` fills with **Met in your stories** (see [reading.md](reading.md)). Browse knows nothing about texts itself, and without the widget the place is not there.
- `browse-learn-now` shows **Learn now**, a link to `/learn?now=<id>`, as the primary action in the panel on every page whose point the Learner has not introduced. Once it is introduced the button is gone.
- `browse-cram-this` shows **Cram this**, a link to `/cram?items=<id>`, on every page: next to Learn now, or as the primary action once the point is introduced.
- `browse-locked` shows the **Locked** badge on a page when `learning-path` says the point is locked for this Learner.
- `browse-level-labels` prints the level as plain `N5`..`N1` or `Unlevelled`, with no estimate marker.
- `browse-api` answers `GET /api/browse/levels/:level`, `/search?q=` and `/items/:id` for a logged-in Learner only: 401 without a session; 400 `{ message }` for an unknown level, a malformed id, an unknown or duplicate query key, or a `q` that is missing, empty, padded with whitespace or over 100 characters; 404 for a well-formed id that is not a Grammar Point. The web screen shows "There is no such Grammar Point." for a malformed id without calling the API, and "Your cards could not load." when a reply does not match the contract. Each item of a level list or a search carries the Learner's `mastery`, `new` for anything not yet taught, and the `pattern` printed on its card.

## How to get to it (user POV)

- Log in, then click **Cards** in the rail (`http://localhost:5173/browse`).
- Pick a level, or type in **Search**, then press a card.

## Driving it with Playwright

Preconditions:

- Baseline, plus a verified Learner logged in (account slice) and the N5 fixture graph loaded: `DATABASE_URL=<verify db url> pnpm --filter @ibbun/content-graph seed:fixture`.
- The database is migrated (`pnpm db:migrate`). The `content_graph.search_text` view lets search find a point by its forms.

- **List.** Open `/browse`. `verify.sh shot /browse browse/list`. The heading reads "Your cards", the tab N5 is selected, and for a new Learner the list "New, still face down" holds 10 cards under "10 Grammar Points at N5." There is no Kanji, Words or Grammar tab. Click **N1**: the page reads "No Grammar Points at N1 yet. Pick another level above."
- **Mastery.** After placement marks a point Known, or a batch is learned, reload: that card stands in the part of the box for its Mastery. Cross-check with `curl -s -b <cookie> http://localhost:5173/api/browse/levels/N5`.
- **Search by meaning and pattern.** Type `topic marker` in **Search**. The tabs go, the list "Search results" holds 〜は with its level, and the line reads `1 Grammar Point match "topic marker".` Type `〜を`: 〜を is listed. Type `zzzz`: `No Grammar Point matches "zzzz".` with **Clear the search**; click it and the N5 list returns with the box empty.
- **Search by form.** In `psql`, `select title, forms from content_graph.grammar_point where title like '〜て%'` picks a point whose form text differs from its title (the fixture has none, so add one with an `update` and say so in the evidence). Type that form: the point is listed.
- **Words and Kanji stay out.** Search `moon` and `日`: nothing is listed. `curl -s -o /dev/null -w '%{http_code}' -b <cookie> http://localhost:5173/api/browse/items/<a Word id>` prints `404`, and so does a Kanji id.
- **Page.** Press a card. It flies to its page. `verify.sh shot /browse/items/<id> browse/page`. The heading is the pattern, the pills read the level and the Mastery, and the page lists Forms, Formation, Register, the Japanese Explanation, Sentences with this card, and Related grammar when the point has links. Learn now is the primary action in the panel at the bottom. **Back to your cards** returns to the box.
- **Page, locked.** `curl -s -b <cookie> http://localhost:5173/api/browse/items/<id>` has `"locked": true` exactly when the page shows **Locked**. In the fixture with a new Learner, some points are not locked and the rest are.
- **Learn now.** On any page the Learner has not introduced, the **Learn now** link's `href` is `/learn?now=<that id>`. After placement marks the point Known (placement slice), reload: **Learn now** is gone, the badge is gone, and **Cram this** is the primary action.
- **Cram this.** **Cram this** goes to `/cram?items=<id>` and starts a Cram of that one point.
- **No position numbers.** Read the text and ARIA snapshot of a locked page: no rank, order or "#N" appears.
- **Strict input.** `curl -s -w '%{http_code}' -b <cookie> 'http://localhost:5173/api/browse/search?q=%20'`, `...search?q=a&q=b`, `.../levels/N9` and `.../items/not-an-id` each print a `{ message }` body and `400`.
- **Logged out.** In a fresh context open `/browse`. The page reads "Log in to open your cards." and `curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/browse/levels/N5` prints `401`.
- **Spec.** `pnpm exec playwright test --project=learner slices/browse/tests` passes. `box.spec.ts` checks both screens at six sizes (nothing cut, no sideways scroll, targets of 44px or more) and the contrast of every text in all four looks, light and dark. `BROWSE_SHOTS=<folder>` saves the screenshots.

## Gotchas

- Levels shown on a page are the current JLPT Level from core `content-graph/levels` (Editorial > List > Derived, else Unlevelled). To check a page's level against the store: `psql "$DATABASE_URL" -c "select level from content_graph.computed_level where record_id = '<study item id>'"`.
- A Retired Word no longer redirects: Words have no pages here, so its old address is a 404.
- Listening Clips are not browsable: `/browse/items/<clip id>` is a 404.
- The Learn slice reads `?now=`; until it is merged **Learn now** lands on `/learn` without starting the item.
- `/api/browse/search` returns at most 50 results, exact matches first. Within a tier, points on a JLPT Level come first (easiest first), then the shorter label. The search is limited to Grammar Points in the store, so Word and Kanji matches never use up the 50. A romaji query is also searched as hiragana.
- A level list holds every Grammar Point of the level, laid out all at once.
- Unlevelled Grammar Points are not on any level's list; they appear in a search with the level "Unlevelled".
