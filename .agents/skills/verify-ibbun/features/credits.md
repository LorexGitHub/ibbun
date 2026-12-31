# credits

The public Credits page at `/credits`. Anyone, signed in or not, sees every source ibbun uses with its licence, a link, and the version and date currently live. It lies on the karuta table ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)): the title on the mat, the sources, the note and the software licences on three sheets of paper. Below the table it says that JLPT levels are estimates and credits Jonathan Waller and stephenmk with links. KanjiVG, UniDic, ja Wiktionary and VOICEVOX are not credited: ibbun no longer uses them. The footer's Credits link on every screen leads here. It is there in showcase mode too.

## Sub-features

- `credits-sources` lists JMdict, KANJIDIC2, JMnedict, KRADFILE, JmdictFurigana, Tatoeba, Waller/Tanos, yomitan-jlpt-vocab (stephenmk) and hanabira, each a link with its licence name.
- `credits-live-version` shows `<version> · <date>` for a source with an applied Import Run, and `not imported yet` for one without. After `pnpm content:import`, KANJIDIC2 and yomitan-jlpt-vocab (stephenmk) show a version and date.
- `credits-no-retired-sources` shows no KanjiVG, UniDic, ja Wiktionary or `VOICEVOX:<character>` row, even when a `voicevox` Provenance row exists.
- `credits-level-note` says levels are estimates and links Jonathan Waller and stephenmk.
- `credits-software` is a "Software" sheet with the link `Open source licences` to `/licences.txt`, in a new tab. It shows for visitors and in the trial, and also while the sources load or when they fail. The file lists every npm package in the web build with its version, licence and licence text.
- `credits-fit`: under 640px each source is a block of name, licence and `Live version: ...`, so the table never scrolls sideways. `credits-look`: text is at 4.5 to 1 or more in all four looks, light and dark.
- `credits-api` answers `GET /api/credits` without a session. Any query string, including a repeated key, answers 400 `{ message }`; a request with a non-empty body answers 413.

## How to get to it (user POV)

- In Settings, click `All sources and licences`, or open `http://localhost:5173/credits`.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.
- For a live version, one applied Import Run exists: `psql "$DATABASE_URL" -c "insert into content_graph.import_run (id,dataset,upstream_version,checksum,status,counts,applied_at) values (gen_random_uuid(),'jmdict','2026-11-02','x','applied','{}',now())"`. To prove no voice row appears, add a `provenance` row with licence `voicevox` and author `四国めたん`.

- **Sources.** Run `verify.sh shot /credits credits/page`. `page.aria.txt` has a `Credits` level-1 heading and a table row with a link for each source listed in `credits-sources`.
- **Live version.** In `page.aria.txt` the JMdict row ends `2026-11-02 · <today>` after the insert above; every other row ends `not imported yet`.
- **Level note.** `page.aria.txt` has the heading `JLPT levels are estimates` and links named `Jonathan Waller` and `stephenmk`.
- **No retired credits.** `page.aria.txt` contains none of `KanjiVG`, `UniDic`, `Wiktionary`, `VOICEVOX`, `National Institute for Japanese Language and Linguistics`, `Neither the name of the copyright holder`.
- **Settings entry.** Signed in, open `/settings`, read the EDRDG acknowledgement under `Credits`, click `All sources and licences`. No other screen shows the acknowledgement. The URL becomes `/credits`.
- **Software licences.** Run `pnpm gate:licences`: it builds the web app and prints `licences gate passed`. Then run `pnpm --filter @ibbun/web exec vite preview --port 4173`, open `http://localhost:4173/credits` and click `Open source licences`. A new tab shows plain text starting `Open source licences`, with entries for `three`, `react` and `lucide-react`.
- **No sign-in.** Run `curl -s http://localhost:5173/api/credits`. It prints JSON starting `{"credits":[{"name":"JMdict"`, with no cookie sent.
- **Fit, looks and motion.** `slices/credits/tests/table.spec.ts` checks every source and licence, the six sizes, the eight looks and reduced motion, with the shared checks in `e2e/tests/karuta-checks.ts`. Set `KARUTA_SHOTS=<folder>` to keep a screenshot of each.
- **Slice spec.** `slices/credits/tests/credits.spec.ts` covers the page. It runs in the `learner` project, which exists once `slices/account/register.ts` does; until then run it with a config whose `testMatch` is `slices/*/tests/**/*.spec.ts`.

## Gotchas

- `/licences.txt` exists only after a production build. Under `vite dev` (and so under `verify.sh up`) the link opens the app's own page. Use `vite preview` as above.
- The page has no nav entry; Settings links to it.
- A fresh database has no Import Run, so every row reads `not imported yet`. That is correct, not a failure.
- If `DATABASE_URL` is unset, blank, padded with spaces or not a `postgres://` URL, the API answers `/api/credits` with a 500; `verify.sh up` sets it.
- `curl -s -o /dev/null -w '%{http_code}' 'http://localhost:5173/api/credits?x=1'` prints `400`.
- The page shows the "did not load" alert for a response with an unknown key, a blank name, a non-http(s) link or more than 100 rows.
- If `/api/credits` fails, the page is an alert "Not loaded · The credits did not load" with **Try again**, which asks again.
