# README video

`assets/demo.mp4` and `assets/demo.webp`, at the top of the README: one camera path through a room built from the app's own look. It opens with the card box from the login page, then shows a generated story, word lookups, a lesson, spaced repetition and progress by level.

It is an illustration, not a screen recording. The story is one the app generated, and the lookups are real dictionary entries. The progress bars are made up.

| File | What it does |
| --- | --- |
| `film.ts` | The room, the timeline and the camera (three.js). Uses the card box from `slices/account/web/box`. |
| `sheets.html` | Every caption, card and page of text, photographed into textures. |
| `page.html` | The page the film is drawn on, with the closing icon and name. |
| `score.py` | The piano music, synthesised without samples. |
| `render.mjs` | Draws the frames and writes the files. |

## Make it

You need a GPU, ffmpeg with libwebp, internet access for the fonts, and Python with NumPy (set `PYTHON` to use a virtual environment).

```sh
node assets/showcase/film/render.mjs film           # demo.mp4 and demo.webp, about 12 minutes
node assets/showcase/film/render.mjs poster         # assets/showcase/poster-film.png
node assets/showcase/film/render.mjs stills 9.5 18  # single moments, in target/film
```

The video shows sentences from hanabira.org and meanings from JMdict. Keep their credit in the README.
