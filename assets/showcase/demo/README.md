# README video

`assets/demo.mp4` and `assets/demo.gif`, at the top of the README: a demo Learner uses the real app. Loading is cut out; nothing else is staged.

| File | What it does |
| --- | --- |
| `seed-demo.mjs` | Makes a demo Learner: N5 and N4 known, two weeks of N3 Reviews, learning N2, with the stories the database already has. |
| `record.mjs` | Plays that Learner through the front page, Today, Learn, Read, Cards and the four looks, and writes both files. |

## Make it

You need the app running on the real content ([getting started](../../../docs/getting-started.md#the-real-content)), at least one approved Batch Text, and ffmpeg.

```sh
node --env-file=.env assets/showcase/demo/seed-demo.mjs      # prints the demo email
EMAIL=<that email> node assets/showcase/demo/record.mjs
```

The recorder looks up 先輩 in the first unread story. If your stories don't have that word, change it in `record.mjs`.

The video shows sentences from hanabira.org and a meaning from JMdict. Keep their credit in the README.
