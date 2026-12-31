# PROTOTYPE: three README videos

Question: which structure explains ibbun best to someone who knows no Japanese?

- `a`: one lesson, start to finish (desktop)
- `b`: "Can you read this?", the AI story first, then how you get there (desktop)
- `c`: one pattern, ながら, from first meeting to typing it weeks later (phone)

`seed.mjs` makes the Learner in a scratch database `ibbun_video`, `record.mjs <take> <email>` films a take from `takes.mjs`, `render.mjs <a|b|c>` cuts it from `edits.mjs`. Output goes to `target/video/`.

What is not as in the live app: `link.mjs` runs the import's matchers on a new story straight away (without it a fresh story has no highlighted grammar or tappable words), and the takes were filmed with `BATCH_TEXT_WAIT_MS` raised from 20 s. Story translations in the captions are hand-written.
