# PROTOTYPE: three README videos

Question: which structure explains ibbun best to someone who knows no Japanese?

- `a`: one lesson, start to finish (desktop)
- `b`: "Can you read this?", the AI story first, then how you get there (desktop)
- `c`: one pattern, ながら, from first meeting to typing it weeks later (phone)

`seed.mjs` makes the Learner in a scratch database `ibbun_video`, `record.mjs <take> <email>` films a take from `takes.mjs`, `render.mjs <a|b|c>` cuts it from `edits.mjs`. Output goes to `target/video/`.

What is not as in the live app: `link.mjs` runs the import's matchers on a new story straight away (without it a fresh story has no highlighted grammar or tappable words), and the takes were filmed with `BATCH_TEXT_WAIT_MS` raised from 20 s. Story translations in the captions are hand-written.


## Second round: show the app, not a lesson

Verdict on a/b/c: rejected, they teach Japanese or show a use case. Copy must be professional and short, no slogans. Three app-first cuts in `ads.mjs`:

- `d`: feature tour, 50 s
- `e`: commercial, 26 s
- `f`: AI spot, 29 s

`seed-tour.mjs` makes the experienced Learner, `music.py` synthesises the music (no samples). Practice Texts were filmed with `waitMs` raised from 20 s. Waits are cut; only `f` says so on screen.

## Third round: the commercial's copy in different styles

Verdict on d/e/f: right direction, wanted other styles. In `styles.mjs`: `g` close-up (28.5 s), `h` studio, light and 3D (29.5 s), `i` wall of screens (35 s).

## Fourth round: wording and music

Verdict: no "AI" in the copy ("Generated stories, based on grammar points"); the electronic track is out. `score.py <seconds> <out.wav> <piano|lofi|strings|ambient>` makes four new styles: strings on `g`, piano on `h`, lofi on `i`.

## Fifth round: through the room

Verdict on g/h/i: liked `i` and `h`, `h` most, but not as they were. Wanted: the app's style rather than its screens, the login box first, and only generated stories, lookup, lessons, spaced repetition, levels and progress.
`room/film.mjs` renders `j-room.mp4` (43 s): the app's real login scene, then one three.js camera path. `room/sheets.html` makes the paper textures, `room/room.ts` is the film. `KEEP=1` reuses the textures.

## Sixth round

Verdict on `j`: right film. Removed: login form, the 686 count and the stand of cards, long grammar explanations. The end is the icon and the name only. `room/film.mjs` now renders `k-room.mp4` (39.4 s) and no longer needs the web app; each frame averages 32 samples for soft light and motion blur.

## Seventh round

`l-room.mp4` (42.8 s): the lookup shows three kanji words with their readings and meanings from the content graph, and the lesson card no longer shows its back on the way in.
