# Screens

What each screen does, and which ones are still being rebuilt for the pivot to grammar and texts ([ADR 0019](adr/0019-grammar-points-are-the-only-study-item.md), [ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md)). Every screen has the karuta design ([ADR 0029](adr/0029-karuta-visual-design.md)). The rail has Today, Learn, Read and Cards; Placement, Cram and the level pages are reached from Cards.

| Screen | What it does | State |
| --- | --- | --- |
| Today | How many Reviews are due, Unread texts, the next step, your streak and your progress from N5 to N1. | Rebuilt in [#361](https://github.com/LorexGitHub/ibbun/issues/361) and [#368](https://github.com/LorexGitHub/ibbun/issues/368) |
| Reviews | Your due Grammar Point Reviews, a Wrap-Up of what you missed, and Ghosts from earlier sessions. You can flag an answer you think was right. | Rebuilt in [#359](https://github.com/LorexGitHub/ibbun/issues/359) and [#365](https://github.com/LorexGitHub/ibbun/issues/365) |
| Learn | Batches of new Grammar Points from your Active Levels: a lesson, a quiz, and after every N batches, Batch Texts to read. You can also learn any Grammar Point right away. | Rebuilt in [#358](https://github.com/LorexGitHub/ibbun/issues/358) and [#366](https://github.com/LorexGitHub/ibbun/issues/366) |
| Reading | Read a text as a session, with tappable grammar and Word glosses. Lists Unread texts first, then past Batch Texts and Practice Texts. | Rebuilt in [#360](https://github.com/LorexGitHub/ibbun/issues/360) and [#367](https://github.com/LorexGitHub/ibbun/issues/367) |
| Placement | Choose the cards of a JLPT Level you already know, so they skip Learn. | Rebuilt in [#362](https://github.com/LorexGitHub/ibbun/issues/362) |
| Cram | Extra practice on Grammar Points you pick. Cram never changes your schedule. | Rebuilt in [#350](https://github.com/LorexGitHub/ibbun/issues/350) |
| Cards | Every Grammar Point, with its Examples and links. | Rebuilt in [#363](https://github.com/LorexGitHub/ibbun/issues/363) |
| Settings | Appearance (four looks, light or dark), your account, your Active Levels and your study preferences. | Rebuilt in [#355](https://github.com/LorexGitHub/ibbun/issues/355) |
| Approval | Supervisor only: the Content Approval queue for generated content. | Done |
| Import | Supervisor only: reports on Import Runs from the open datasets. | Done |

## Content

The worker imports the open datasets on a schedule: JMdict, KANJIDIC2, Tatoeba, the JLPT level lists and the Grammar Point seed. Words and Kanji are dictionary data that texts and checks read; only Grammar Points are studied. The worker also generates content with an LLM, and an LLM reviewer checks each draft before it reaches a Learner. See [import-pipeline.md](import-pipeline.md) and [content-approval.md](content-approval.md).

## Scheduling

Reviews use FSRS. Grammar Points move through Anki-style stages (New, Learning, Young, Mature), so each one comes back shortly before you'd forget it. See [learning-path.md](learning-path.md).
