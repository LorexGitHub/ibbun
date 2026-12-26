# JLPT N3, N2 and N1 Grammar Points

A merged list of N3–N1 Grammar Points from the two sources [licensing.md](../licensing.md) approves for grammar. It is input for generating example sentences, so it holds patterns only, no sentences. Terms follow [CONTEXT.md](../../CONTEXT.md); the merge rules follow [grammar-points.md](../grammar-points.md).

## Sources

| Source | Licence | What was read |
|---|---|---|
| hanabira | CC BY 4.0, link to https://hanabira.org required | `grammar_json/grammar_ja_N3_full_alphabetical_0001.json`, `…_N2_…` and `…_N1_…` from https://github.com/tristcoil/hanabira.org-japanese-content at commit `1462bb37f0eb229fea58a18eb4855428bdbffa25` |
| Jonathan Waller, Tanos | CC BY, version unstated ("credit my site", link back) | The grammar list pages in the 2020 Wayback snapshot: https://web.archive.org/web/2020id_/http://www.tanos.co.uk/jlpt/jlpt3/grammar/, `…/jlpt2/grammar/` and `…/jlpt1/grammar/` |

These are the same lists the import slice reads (`slices/import/sources/grammar-seed/download.ts`). They were downloaded on 2026-12-13; since #554 the Tanos entries are in the repo as `slices/import/sources/grammar-seed/tanos-points.json`. The Tanos N1/N2 "grammar usage" pages (Kanzen Master content) were not used, nor any textbook or Bunpro material.

## Levels are estimates

The JLPT has published no official grammar list since the 2010 revision. hanabira's levels are its authors' assignment. Tanos's lists come from the pre-2010 test; Waller estimated the N3 split and N2 is the old level 2. When hanabira and Tanos disagree, the row keeps hanabira's level and says so in notes, per the level rule in [grammar-points.md](../grammar-points.md#jlpt-level).

## Counts

| Level | Rows |
|---|---|
| N3 | 158 |
| N2 | 234 |
| N1 | 252 |
| Total | 644 |

- 568 hanabira points and 197 Tanos entries were read.
- 123 rows are hanabira points that Tanos also lists (sources `hanabira, Tanos`). 121 Tanos entries were merged into them.
- 445 rows are hanabira-only and 76 rows are Tanos-only.

## How to read the tables

- **pattern**: the hanabira title with slot words (Noun, Verb, A, B) replaced by `～`, or the Tanos title.
- **reading**: hiragana, only where the pattern has kanji.
- **meaning**: a short gloss. For hanabira rows it is cut down from hanabira's `short_explanation`. Tanos list pages carry no meanings, so Tanos-only glosses were written for this list.
- **source ids**: `h:<level>/<index>` is the entry's position in that level's hanabira file (0-based, the same key the import uses). `t:<id>` is the Tanos `grammarid`.
- **notes**: level disagreements, near-duplicates, and the `Tanos only` flag. Source `hanabira` alone means hanabira-only.
- Rows are sorted by kana code point (gojūon, with voiced kana next to their base), ignoring `～` and punctuation.
- hanabira lists some patterns at two levels and some twice in one level. Each listing is its own row, flagged in notes; a reviewer decides which to keep.
- Matching was by normalised pattern, plus a hand-made alias table for variants (によると / によれば, ず / ずに, て初めて / てはじめて). A Tanos entry can merge into more than one hanabira row.


## N3

| pattern | reading | meaning | sources | source ids | notes |
|---|---|---|---|---|---|
| ～上げる | ～あげる | finish ~ing completely | hanabira | h:N3/127 |  |
| いったい |  | what on earth | Tanos | t:413 | Tanos only; also written 一体 |
| ～うちに |  | while; before; during | hanabira | h:N3/1 | also in hanabira N2 |
| ～うとした |  | tried to; attempted to | hanabira | h:N3/2 |  |
| ～おかげで |  | thanks to; because of | hanabira, Tanos | h:N3/3 t:420 |  |
| ～かえって |  | on the contrary; rather | Tanos | t:401 | Tanos only |
| ～かけ |  | half-done; in the middle of | hanabira | h:N3/4 |  |
| ～かなあ |  | I wonder; maybe | hanabira | h:N3/5 |  |
| 必ずしも～とは限らない | かならずしも～とはかぎらない | not necessarily | hanabira | h:N3/129 |  |
| ～から～にかけて |  | from…to; between | hanabira | h:N3/7 | also in hanabira N2 |
| ～かわりに |  | instead of; in place of | hanabira, Tanos | h:N3/8 t:440 |  |
| ～きり |  | only; since; after | hanabira, Tanos | h:N3/9 t:411 |  |
| ～切れない | ～きれない | cannot completely; too many to | hanabira | h:N3/128 |  |
| ～くせに |  | even though; despite; in spite of | hanabira, Tanos | h:N3/10 t:403 | also in hanabira N2; Tanos level N2; hanabira level kept |
| ～くらい |  | about; approximately; to the extent of | hanabira, Tanos | h:N3/11 t:399 |  |
| ～くらい～は～ない |  | at least; the least; no less than | hanabira | h:N3/12 |  |
| 決して～ない | けっして～ない | never; by no means; not at all | hanabira | h:N3/131 |  |
| ～げ |  | -looking; seeming | Tanos | t:479 | Tanos only |
| ～こそ |  | precisely; exactly; it is | hanabira, Tanos | h:N3/13 t:453 |  |
| ～こと |  | nominaliser; the act of ~ | hanabira | h:N3/14 |  |
| ～ことだ |  | should; it is important; it is necessary | hanabira | h:N3/15 |  |
| ～ことにしている |  | I make it a rule to; I always make sure to | hanabira | h:N3/16 |  |
| ～ことになっている |  | it is arranged/expected that; be supposed to | hanabira | h:N3/17 | also in hanabira N2 |
| ～ことになる |  | it has been decided that | Tanos | t:361 | Tanos only |
| ～ことは…が |  | it is true that ~, but | hanabira | h:N3/18 |  |
| ～ことはない |  | not necessary | hanabira | h:N3/19 |  |
| ～さ |  | -ness; degree of | hanabira | h:N3/20 |  |
| ～最中に | ～さいちゅうに | in the middle of | hanabira | h:N3/130 |  |
| ～さえ |  | even; if only; as long as | hanabira, Tanos | h:N3/21 t:426 |  |
| さらに |  | furthermore; even more | Tanos | t:421 | Tanos only; also written 更に |
| ～しかない |  | only; no other option but; nothing else but | hanabira | h:N3/22 |  |
| すこしも～ない |  | not at all; none whatsoever | hanabira | h:N3/23 |  |
| すでに |  | already | Tanos | t:423 | Tanos only; also written 既に |
| ～ずに |  | without doing; not doing | hanabira, Tanos | h:N3/24 t:438 |  |
| せいぜい |  | at most; as much as possible | Tanos | t:464 | Tanos only |
| ～せいで |  | because of (bad result); due to | hanabira | h:N3/25 |  |
| ～せてください |  | please let me | hanabira | h:N3/26 |  |
| ～その上～ | ～そのうえ～ | in addition to; besides; furthermore | hanabira | h:N3/0 |  |
| ～その結果 | ～そのけっか | as a result; in consequence | hanabira | h:N3/28 |  |
| ～そのために |  | for that reason; therefore | hanabira | h:N3/27 |  |
| ～それと～ |  | and; also | hanabira | h:N3/29 |  |
| ～？それとも～？ |  | or; either…or | hanabira | h:N3/30 |  |
| ～たて |  | freshly; just | hanabira, Tanos | h:N3/33 t:396 |  |
| ～たとえ～ても |  | even if; no matter how | hanabira | h:N3/34 |  |
| ～たところ |  | after; just when; upon | hanabira | h:N3/35 | also in hanabira N2 |
| ～たとたん |  | as soon as; the moment; the instant | hanabira | h:N3/36 | also in hanabira N2 |
| ～たばかり |  | just did | Tanos | t:359 | Tanos only |
| ～たびに |  | every time; whenever | hanabira, Tanos | h:N3/37 t:469 |  |
| ～ために |  | for; because of | Tanos | t:436 | Tanos only |
| ～だけしか |  | only; nothing but | hanabira | h:N3/31 |  |
| だけど |  | but; however; even though | hanabira | h:N3/32 |  |
| ～だものだ |  | (it is) because; that is how it is | hanabira | h:N3/38 |  |
| ～ちゃった |  | ended up doing; did accidentally | hanabira | h:N3/39 |  |
| ～っけ？ |  | was it ~? (trying to recall) | hanabira | h:N3/41 |  |
| ～っぱい |  | full; full of; filled with | hanabira | h:N3/42 |  |
| ～っぱなし |  | leaving ~ on; left as is | hanabira, Tanos | h:N3/43 t:353 | also in hanabira N2; Tanos level N1; hanabira level kept |
| つい |  | unintentionally; just now | Tanos | t:424 | Tanos only |
| ～ついでに |  | while; by the way | hanabira | h:N3/40 |  |
| ～つまり |  | in other words; that is to say | hanabira | h:N3/44 |  |
| ～つもりでした |  | was planning to; meant to | hanabira | h:N3/45 |  |
| ～ている |  | is ~ing; has been; has | hanabira | h:N3/119 |  |
| 的 | てき | -ic; -like (suffix) | Tanos | t:383 | Tanos only |
| ～てくれと |  | (told me) to do | hanabira | h:N3/46 |  |
| ～てごらん |  | suggest or invite someone to try doing something | hanabira | h:N3/47 |  |
| ～てはじめて |  | only after; not until | hanabira, Tanos | h:N3/49 t:365 |  |
| ～てほしい |  | I want you to do | hanabira | h:N3/50 |  |
| ～てみる |  | try doing and see | hanabira | h:N3/101 |  |
| ～ても |  | even if; even though; although | hanabira, Tanos | h:N3/51 t:447 |  |
| ですから～ |  | because; since; so | hanabira | h:N3/48 |  |
| ～といいなあ |  | it would be nice if; I hope that | hanabira | h:N3/52 |  |
| ～という |  | called; that is to say; like | hanabira | h:N3/53 | also in hanabira N1 |
| ～ということだ |  | I heard; it means; it can be said | hanabira | h:N3/54 |  |
| ～というと |  | when it comes to; speaking of | hanabira | h:N3/55 |  |
| ～というの～ |  | the reason is that | hanabira | h:N3/56 |  |
| ～というのは |  | that is to say; by that, I mean | hanabira | h:N3/57 | also in hanabira N2 |
| ～というより |  | rather than; more like; instead of | hanabira | h:N3/58 |  |
| ～といっても |  | even though; although; but | hanabira, Tanos | h:N3/59 t:388 | Tanos level N2; hanabira level kept |
| ～とおり |  | as is; as stated; as instructed | hanabira | h:N3/60 | also in hanabira N2 |
| ～とく |  | do in advance (casual ておく) | hanabira | h:N3/61 |  |
| ～ところが |  | however; but; even though | hanabira | h:N3/62 |  |
| ～ところだった |  | was just about to; almost; nearly | hanabira | h:N3/63 |  |
| ところで |  | by the way; speaking of | hanabira | h:N3/64 |  |
| ～としたら |  | if; suppose; assuming | hanabira, Tanos | h:N3/65 t:394 | also in hanabira N2 |
| ～として |  | as; in the capacity of | hanabira, Tanos | h:N3/66 t:449 |  |
| ～とても～ない |  | cannot possibly | Tanos | t:363 | Tanos only |
| どうしても |  | no matter what; by all means | Tanos | t:457 | Tanos only |
| どうやら |  | it seems; apparently | Tanos | t:417 | Tanos only |
| ～どんなに～ことか |  | how very ~! | hanabira | h:N3/67 |  |
| どんなに～ても |  | no matter how much; even if | hanabira | h:N3/68 |  |
| ～ないうちに |  | before ~ (while not yet) | Tanos | t:455 | Tanos only; near-duplicate of うちに |
| ～ないことはない |  | it is not impossible; can if one tries | hanabira | h:N3/69 | also in hanabira N2 |
| ～ないで |  | without doing ~; without ~ing | hanabira, Tanos | h:N3/6 t:366 |  |
| ～ないと |  | if… not; unless; must | hanabira | h:N3/70 |  |
| なかなか |  | quite; not easily (with neg.) | Tanos | t:431 | Tanos only; related to なかなか～ない (Tanos N2) |
| ～なぜなら |  | because; the reason is | hanabira | h:N3/71 |  |
| ～など |  | such as; things like; among others | hanabira | h:N3/72 |  |
| ～なんか |  | things like; something like | hanabira | h:N3/73 |  |
| ～において |  | in; at; in the field of | hanabira, Tanos | h:N3/74 t:477 | also in hanabira N2 |
| ～にかわって |  | in place of; on behalf of; instead of | hanabira | h:N3/75 |  |
| ～に関して | ～にかんして | regarding; concerning | hanabira, Tanos | h:N3/84 t:405 |  |
| ～に比べて | ～にくらべて | compared with | hanabira | h:N3/83 |  |
| ～にしては |  | for; considering | hanabira | h:N3/76 |  |
| ～にしても |  | even if; no matter; regardless of | hanabira | h:N3/77 |  |
| ～に対して | ～にたいして | toward; against; in contrast to | hanabira | h:N3/82 | also in hanabira N2 |
| ～に違いない | ～にちがいない | must be; no doubt | Tanos | t:429 | Tanos only |
| ～について |  | about; concerning; regarding | hanabira | h:N3/78 |  |
| ～にとって |  | for; to; from the perspective of | hanabira | h:N3/79 |  |
| ～になれる |  | can become | Tanos | t:428 | Tanos only |
| ～には～の～がある |  | there is a ~ in | Tanos | t:402 | Tanos only |
| ～によって |  | by; depending on; due to | hanabira, Tanos | h:N3/80 t:371 |  |
| ～によれば |  | according to; based on; by | hanabira, Tanos | h:N3/81 t:439 |  |
| ～の～ |  | of; noun linker | hanabira | h:N3/85 |  |
| ～のような |  | like; such as | Tanos | t:373 | Tanos only |
| ～は～くらいです |  | A is about as ~ as | Tanos | t:385 | Tanos only |
| ～始める | ～はじめる | begin to | Tanos | t:446 | Tanos only |
| ～はずだ |  | should; it is supposed to | hanabira | h:N3/88 |  |
| ～は～で有名 | ～は～でゆうめい | A is famous for B | Tanos | t:381 | Tanos only |
| ～はもちろん～も |  | not only… but also; of course… and | hanabira | h:N3/91 |  |
| ～ばかり |  | only; nothing but; always | hanabira, Tanos | h:N3/86 t:377 |  |
| ～ばかりか～も |  | not only ~ but also | hanabira | h:N3/87 | also in hanabira N2 |
| ～ば～のに |  | if only; wish | hanabira | h:N3/89 |  |
| ～ば～ほど |  | the more ~, the more ~ | hanabira, Tanos | h:N3/90 t:374 |  |
| ～ばよかった |  | I wish; it would have been better if | hanabira | h:N3/92 |  |
| ～ふりをする |  | pretend; act like | hanabira, Tanos | h:N3/93 t:416 |  |
| ～べきだ |  | should; ought to | hanabira | h:N3/94 |  |
| ～ほど～ |  | about; to the extent; as much as | hanabira, Tanos | h:N3/95 t:389 |  |
| まさか |  | surely not; no way | Tanos | t:408 | Tanos only |
| ～ますように |  | I hope that; may ~ | hanabira | h:N3/96 |  |
| まったく～ない |  | not at all | hanabira | h:N3/97 |  |
| ～まで |  | until; up to; as far as | hanabira | h:N3/98 |  |
| ～まま |  | as it is; unchanged | hanabira, Tanos | h:N3/99 t:391 |  |
| まるで～よう |  | as if; just like; as though | hanabira | h:N3/100 |  |
| ～みたいだ |  | like; seems; looks | hanabira | h:N3/102 |  |
| むしろ |  | rather; instead | Tanos | t:425 | Tanos only |
| ～めったに～ない |  | rarely; seldom | hanabira | h:N3/103 | listed more than once in hanabira N3 |
| ～めったにない |  | hardly; rarely; seldom | hanabira | h:N3/104 | listed more than once in hanabira N3 |
| もしかすると～かもしれない |  | maybe; perhaps; might | hanabira | h:N3/105 |  |
| もし～たなら |  | if; in case | hanabira | h:N3/106 |  |
| もし～ても |  | even if | hanabira | h:N3/107 |  |
| もしも～なら |  | if; in case; suppose | hanabira | h:N3/108 |  |
| ～ようと思う | ～ようとおもう | I think I will; intend to | hanabira | h:N3/110 |  |
| ～ようとしない |  | won't even try to; refuse to | hanabira | h:N3/109 |  |
| ～ように |  | in order to; so that; like | hanabira, Tanos | h:N3/111 t:452 | near-duplicate of the other two hanabira N3 ように rows |
| ～ように |  | so that; in order to | hanabira | h:N3/112 | near-duplicate of N3 ように (purpose) |
| ～ように |  | like; as if; in order to | hanabira | h:N3/113 | near-duplicate of N3 ように (purpose) |
| ～ように言う | ～ようにいう | to tell (someone) to; to say to (someone) | hanabira | h:N3/116 |  |
| ～ようにしましょう |  | a suggestion to make an effort or try to do something | hanabira, Tanos | h:N3/114 t:445 |  |
| ～ようになった |  | became able to; started to; now can | hanabira, Tanos | h:N3/115 t:360 |  |
| ～らしい |  | I heard; it seems; apparently | hanabira, Tanos | h:N3/117 t:364 |  |
| ～られた |  | was/were; has/have been | hanabira | h:N3/118 |  |
| ～わけがない |  | something is impossible or unreasonable | hanabira | h:N3/120 | also in hanabira N2 |
| ～わけだ |  | no wonder; it means | hanabira, Tanos | h:N3/121 t:370 | also in hanabira N2; Tanos level N2; hanabira level kept |
| ～わけではない |  | it does not mean that | hanabira | h:N3/122 | also in hanabira N2 |
| ～わけにはいかない |  | cannot (for social/moral reasons) | hanabira, Tanos | h:N3/123 t:433 | also in hanabira N2; Tanos level N2; hanabira level kept |
| わざわざ |  | go to the trouble of | Tanos | t:393 | Tanos only |
| ～わりには |  | despite; considering; even though | hanabira, Tanos | h:N3/124 t:338 | Tanos level N1; hanabira level kept |
| ～んだって |  | I heard; they said | hanabira | h:N3/125 |  |
| ～んだもん |  | because | hanabira | h:N3/126 |  |

## N2

| pattern | reading | meaning | sources | source ids | notes |
|---|---|---|---|---|---|
| あえて |  | dare to | Tanos | t:412 | Tanos only |
| ～あげく |  | in the end; finally; after | hanabira | h:N2/37 |  |
| ～あまり |  | so much ~ that; out of excess | hanabira | h:N2/38 |  |
| ～あるいは～ |  | a or B; either A or B | hanabira | h:N2/0 |  |
| 以外の | いがいの | other than | Tanos | t:375 | Tanos only |
| ～以上 | ～いじょう | since; as long as | hanabira | h:N2/177 |  |
| いったん～ば |  | once ~ | Tanos | t:441 | Tanos only |
| ～一方 | ～いっぽう | while; on the other hand | hanabira, Tanos | h:N2/172 t:463 |  |
| ～一方だ | ～いっぽうだ | keep ~ing; more and more | hanabira | h:N2/173 |  |
| いつのまにか |  | before one knows it | Tanos | t:427 | Tanos only |
| いよいよ |  | at last; finally | Tanos | t:419 | Tanos only |
| ～以来 | ～いらい | since; ever since; after | hanabira | h:N2/178 |  |
| ～上で | ～うえで | after; upon | hanabira, Tanos | h:N2/174 t:435 |  |
| ～上に | ～うえに | in addition to; besides; not only… but also | hanabira | h:N2/175 |  |
| ～上は | ～うえは | now that; since; once | hanabira | h:N2/176 |  |
| ～うちに |  | while; before; as long as | hanabira | h:N2/39 | also in hanabira N3 |
| ～恐れがある | ～おそれがある | there is a risk that | hanabira | h:N2/182 |  |
| ～。おまけに～ |  | moreover; besides; not only | hanabira | h:N2/1 |  |
| 思うように | おもうように | as one wishes | Tanos | t:458 | Tanos only |
| および |  | and; as well as | Tanos | t:407 | Tanos only |
| ～折には | ～おりには | when; in case of | hanabira | h:N2/183 |  |
| ～かいがあって |  | to be worth the effort; to pay off | hanabira | h:N2/41 |  |
| ～かいもなく |  | without worth; in vain; fruitless | hanabira, Tanos | h:N2/42 t:339 | Tanos level N1; hanabira level kept |
| ～限り | ～かぎり | as long as; while; to the extent that | hanabira | h:N2/189 |  |
| ～かける |  | in progress; halfway | hanabira | h:N2/43 |  |
| ～か～ないかのうちに |  | as soon as; no sooner than; the moment | hanabira | h:N2/45 |  |
| ～かねない |  | might well (bad outcome) | hanabira, Tanos | h:N2/46 t:418 |  |
| ～かねる |  | cannot; hesitate to (polite refusal) | hanabira, Tanos | h:N2/47 t:471 |  |
| ～かのようだ |  | as if; like; as though | hanabira | h:N2/48 |  |
| ～か～まいか |  | whether or not to | hanabira | h:N2/49 |  |
| ～から言うと | ～からいうと | speaking from; in terms of; from the viewpoint of | hanabira | h:N2/57 |  |
| ～からこそ |  | precisely because; it is precisely because | hanabira | h:N2/50 |  |
| ～からして |  | judging from; to begin with | hanabira | h:N2/51 |  |
| ～からすると |  | from this perspective; considering; judging from | hanabira | h:N2/52 |  |
| ～からといって |  | even though…not necessarily | hanabira | h:N2/53 |  |
| ～からなる |  | consist of | Tanos | t:422 | Tanos only; also written 成る |
| ～から～にかけて |  | from…to; between…and; over | hanabira | h:N2/54 | also in hanabira N3 |
| ～からには |  | since; now that; if | hanabira | h:N2/55 |  |
| ～から見ると | ～からみると | from the standpoint of; in terms of; from the perspective of | hanabira | h:N2/56 |  |
| ～がい |  | worth doing | hanabira | h:N2/40 |  |
| ～が気になる | ～がきになる | be worried about | Tanos | t:456 | Tanos only |
| ～がち |  | tend to; prone to | hanabira, Tanos | h:N2/44 t:459 | Tanos level N3; hanabira level kept |
| ～切る | ～きる | do completely | hanabira | h:N2/179 |  |
| ～気味 | ～ぎみ | slightly; a touch of | hanabira | h:N2/188 |  |
| ～くせに |  | even though (critical) | hanabira, Tanos | h:N2/58 t:403 | also in hanabira N3 |
| ～ことから |  | because; since; due to | hanabira | h:N2/59 |  |
| ～ことなく |  | without doing; not doing; without happening | hanabira | h:N2/35 |  |
| ～ことに |  | to my ~ (emotion) | hanabira | h:N2/60 |  |
| ～ことにする |  | decide to | Tanos | t:362 | Tanos only; related to ことにしている (hanabira N3) |
| ～ことになっている |  | be supposed to; it is the rule that | hanabira | h:N2/61 | also in hanabira N3 |
| ～際に | ～さいに | when; while; on the occasion of | hanabira | h:N2/190 |  |
| ～さえ～ば |  | if only; provided that | hanabira, Tanos | h:N2/62 t:387 | Tanos level N3; hanabira level kept |
| さすがに |  | as expected; even | Tanos | t:461 | Tanos only |
| ～。さて～ |  | now then; well; so | hanabira | h:N2/2 |  |
| ～ざるを得ない | ～ざるをえない | have no choice but to | hanabira | h:N2/63 | also in hanabira N1 |
| ～しか～ない |  | only (with neg.) | Tanos | t:369 | Tanos only; different from hanabira しかない ("no choice but") |
| ～。しかも～ |  | moreover; besides; furthermore | hanabira | h:N2/3 |  |
| ～。したがって～ |  | therefore; consequently; so | hanabira | h:N2/4 |  |
| ～次第 | ～しだい | as soon as; depending on | hanabira | h:N2/185 |  |
| ～次第で | ～しだいで | depending on; based on | hanabira | h:N2/186 |  |
| ～次第です | ～しだいです | it depends on; as soon as | hanabira | h:N2/187 |  |
| ～末 | ～すえ | after; as a result of | hanabira | h:N2/184 |  |
| ～すなわち～ |  | in other words; namely; that is to say | hanabira | h:N2/5 |  |
| ～。すると～ |  | then; when; if | hanabira | h:N2/6 |  |
| ～ずにはいられない |  | cannot help but | hanabira | h:N2/64 |  |
| せいか |  | perhaps because | Tanos | t:398 | Tanos only |
| せっかく |  | with trouble; since ~ specially | Tanos | t:432 | Tanos only |
| せめて |  | at least | Tanos | t:451 | Tanos only |
| ～。そういえば～ |  | speaking of which; by the way; now that you mention it | hanabira | h:N2/7 |  |
| ～そうにない |  | not likely | hanabira | h:N2/65 | also in hanabira N1 |
| ～。そこで～ |  | therefore; because of that | hanabira | h:N2/8 |  |
| ～。それが～ |  | that is exactly what A is | hanabira | h:N2/9 |  |
| ～。それで～ |  | and then; so; because of that | hanabira | h:N2/10 |  |
| ～。それでも～ |  | even so; nevertheless; still | hanabira | h:N2/11 |  |
| ～。それなのに～ |  | even though; despite; but still | hanabira | h:N2/12 |  |
| ～。それなら～ |  | if so, then | hanabira | h:N2/13 |  |
| それにしても |  | even so; be that as it may | Tanos | t:465 | Tanos only |
| ～それはそうと～ |  | by the way; speaking of which | hanabira | h:N2/14 |  |
| ～たかと思ったら | ～たかとおもったら | as soon as; no sooner than | hanabira | h:N2/66 |  |
| ～たきり |  | since then; after | hanabira | h:N2/67 |  |
| たしか |  | if I remember correctly | Tanos | t:380 | Tanos only |
| ～。ただ～ |  | although; but; however | hanabira | h:N2/16 |  |
| ～。ただし～ |  | however; provided that; but only if | hanabira | h:N2/17 |  |
| たちまち |  | instantly | Tanos | t:474 | Tanos only |
| ～たところ |  | when I did ~, (result) | hanabira | h:N2/70 | also in hanabira N3 |
| ～たとたん |  | as soon as; just when | hanabira | h:N2/71 | also in hanabira N3 |
| ～。だが～ |  | but; however | hanabira | h:N2/15 |  |
| ～だけあって |  | as expected of; befitting | hanabira | h:N2/68 |  |
| ～だけましだ |  | at least ~ (could be worse) | hanabira, Tanos | h:N2/69 t:340 | Tanos level N1; hanabira level kept |
| ～。だって～ |  | because; since | hanabira | h:N2/18 |  |
| ～だらけ |  | full of; covered in | hanabira | h:N2/72 |  |
| ～。ちなみに～ |  | by the way; incidentally | hanabira | h:N2/19 |  |
| ～っこない |  | no way; impossible | hanabira | h:N2/73 |  |
| ～っぱなし |  | left as is; non-stop | hanabira, Tanos | h:N2/76 t:353 | also in hanabira N3; Tanos level N1; hanabira level kept |
| ～っぽい |  | -ish; tends to | hanabira, Tanos | h:N2/77 t:404 | Tanos level N3; hanabira level kept |
| ～つつ |  | while; although | hanabira | h:N2/74 | also in hanabira N1 |
| ～つつある |  | be in the process of | hanabira | h:N2/75 |  |
| ～ていられない |  | unable to continue | hanabira | h:N2/78 |  |
| ～てかなわない |  | unbearably | hanabira | h:N2/79 |  |
| ～てからでないと |  | not until; only after | hanabira | h:N2/80 |  |
| ～てこそ |  | only when; precisely because | hanabira | h:N2/81 | also in hanabira N1 |
| ～て当然だ | ～てとうぜんだ | it is natural that | hanabira | h:N2/89 |  |
| ～てはならない |  | must not; cannot; should not | hanabira | h:N2/87 |  |
| ～てまで |  | to the point of; even; so far as to | hanabira | h:N2/88 |  |
| ～でいいです |  | ~ will do | Tanos | t:442 | Tanos only |
| ～でしょうがない |  | extremely | hanabira | h:N2/82 |  |
| ～でたまらない |  | unbearably | hanabira, Tanos | h:N2/83 t:481 |  |
| ～でならない |  | overwhelmingly | hanabira | h:N2/84 |  |
| ～ではないか |  | right? | hanabira | h:N2/86 |  |
| ～ではないだろうか |  | isn't it ~?; I wonder if | Tanos | t:444 | Tanos only |
| ～でばかりはいられない |  | cannot keep just ~ing | hanabira | h:N2/85 |  |
| ～。ということは～ |  | if A, that means B; A implies B | hanabira | h:N2/20 |  |
| ～。というのは～ |  | that is to say; in other words | hanabira | h:N2/21 | also in hanabira N3 |
| ～というものだ |  | that is what ~ is; that is just | hanabira | h:N2/90 |  |
| ～というわけではない |  | it is not that | Tanos | t:376 | Tanos only; near-duplicate of わけではない |
| とうてい |  | (not) possibly | Tanos | t:483 | Tanos only |
| ～とおり |  | as; according to | hanabira | h:N2/92 | also in hanabira N3 |
| ～とか |  | such as; like; or something like that | hanabira | h:N2/93 |  |
| ～ところ |  | when; just about; in the middle of | hanabira | h:N2/94 |  |
| ～としたら |  | if; suppose; assuming | hanabira, Tanos | h:N2/97 t:394 | also in hanabira N3; Tanos level N3; hanabira level kept |
| ～としても |  | even if | hanabira | h:N2/98 |  |
| ～と～ともに |  | together with; along with | hanabira, Tanos | h:N2/99 t:467 | Tanos level N3; hanabira level kept |
| ～とは限らない | ～とはかぎらない | not always; not necessarily | hanabira | h:N2/100 |  |
| どうにか～ないものか |  | is there no way to ~? | hanabira | h:N2/91 |  |
| ～どころか |  | far from; not just; not only | hanabira | h:N2/95 |  |
| ～どころではない |  | far from; no time for | hanabira | h:N2/96 |  |
| ～ないことには～ない |  | unless ~, cannot | hanabira | h:N2/36 |  |
| ～ないことはない |  | it is not that ~ not; could | hanabira | h:N2/101 | also in hanabira N3 |
| ～ないこともない |  | not impossible | hanabira | h:N2/102 |  |
| ～ないで済む | ～ないですむ | get by without | Tanos | t:430 | Tanos only |
| ～ないではいられない |  | cannot help but | hanabira | h:N2/103 |  |
| ～ないわけにはいかない |  | have to; cannot avoid ~ing | Tanos | t:434 | Tanos only; variant of わけにはいかない |
| ～。なお～ |  | moreover; besides; in addition | hanabira | h:N2/22 |  |
| ～なかなか～ない |  | not easily; hardly | Tanos | t:368 | Tanos only; related to なかなか (Tanos N3) |
| ～ながら |  | while (simultaneous) | hanabira | h:N2/104 |  |
| なにしろ |  | anyway; after all | Tanos | t:476 | Tanos only; also written 何しろ |
| なるべく |  | as ~ as possible | Tanos | t:378 | Tanos only |
| 何といっても | なんといっても | after all; above all | Tanos | t:384 | Tanos only |
| ～にあたり |  | at the time of; in; on | hanabira | h:N2/105 |  |
| ～にあたる |  | correspond to; be equivalent to | Tanos | t:372 | Tanos only; different from にあたり (hanabira N2) |
| ～において |  | in; at; on | hanabira, Tanos | h:N2/106 t:477 | also in hanabira N3; Tanos level N3; hanabira level kept |
| ～に応じて | ～におうじて | according to; in response to | hanabira | h:N2/124 |  |
| ～に関わって | ～にかかわって | concerning; in connection with; regarding | hanabira | h:N2/128 |  |
| ～にかかわらず |  | whether or not | hanabira | h:N2/107 |  |
| ～に限り | ～にかぎり | only; limited to; exclusive to | hanabira | h:N2/129 |  |
| ～にかけては |  | when it comes to (skill) | hanabira, Tanos | h:N2/108 t:415 |  |
| ～に決まっている | ～にきまっている | it is obvious; it must be; no doubt | hanabira | h:N2/125 |  |
| ～に気をつける | ～にきをつける | be careful of | Tanos | t:392 | Tanos only |
| ～に応えて | ～にこたえて | in response to; living up to | hanabira | h:N2/123 |  |
| ～に際して | ～にさいして | at the time of; upon; when | hanabira | h:N2/130 |  |
| ～に先立ち | ～にさきだち | before; prior to; preceding | hanabira | h:N2/119 |  |
| ～にしたがって |  | as; with; in accordance with | hanabira | h:N2/109 |  |
| ～にしたら |  | from the perspective of; if I were | hanabira | h:N2/110 |  |
| ～にしろ～にしろ |  | either way; in any case; be it | hanabira | h:N2/111 | also in hanabira N1 |
| ～に過ぎない | ～にすぎない | just; nothing more than; merely | hanabira, Tanos | h:N2/127 t:473 | Tanos level N3; hanabira level kept |
| ～に沿って | ～にそって | along; in line with | hanabira | h:N2/126 |  |
| ～に対して | ～にたいして | toward; against; in contrast to | hanabira | h:N2/122 | also in hanabira N3 |
| ～につき |  | due to; regarding; per | hanabira | h:N2/25 |  |
| ～につけ～につけ |  | whenever; each time; whether…or | hanabira | h:N2/112 | also in hanabira N1 |
| ～につれて |  | as; along with; while | hanabira | h:N2/113 |  |
| ～にて |  | at; in; by | hanabira | h:N2/26 |  |
| ～にともなって |  | along with; as a result of | hanabira | h:N2/114 |  |
| ～に反して | ～にはんして | contrary to | hanabira | h:N2/120 |  |
| ～にほかならない |  | nothing but; none other than | hanabira | h:N2/115 |  |
| ～にもかかわらず |  | despite; in spite of; even though | hanabira | h:N2/116 |  |
| ～に基づいて | ～にもとづいて | based on | hanabira | h:N2/121 |  |
| ～により |  | by; through; due to | hanabira | h:N2/117 |  |
| ～にわたって |  | over; throughout; across | hanabira | h:N2/118 |  |
| ～ねばならない |  | must; have to; need to | hanabira | h:N2/131 |  |
| ～の上では | ～のうえでは | on the basis of; in terms of; from the standpoint of | hanabira | h:N2/134 |  |
| ～のことだから |  | since; because; knowing | hanabira | h:N2/27 | also in hanabira N1 |
| のぼる |  | amount to; reach | Tanos | t:484 | Tanos only |
| ～のみならず～も |  | not only ~ but also | hanabira | h:N2/132 |  |
| ～の下で | ～のもとで | under | hanabira | h:N2/135 |  |
| ～のももっともだ |  | it is natural that | hanabira | h:N2/133 |  |
| ～はともかく～は |  | as for | hanabira | h:N2/140 |  |
| ～は抜きにして | ～はぬきにして | leaving ~ aside; without | hanabira | h:N2/143 |  |
| ～はまだしも |  | a is one thing, but B | hanabira | h:N2/141 |  |
| ～はもとより |  | not to mention; of course | hanabira | h:N2/142 |  |
| ～反面 | ～はんめん | on the one hand; on the other hand | hanabira | h:N2/180 |  |
| ～ばいいのに |  | it would be good if (you) ~ | Tanos | t:367 | Tanos only |
| ～ばかりか～も |  | not only… but also | hanabira | h:N2/136 | also in hanabira N3 |
| ～ばかりだ |  | just; only; always | hanabira | h:N2/137 |  |
| ～ばかりに |  | simply because; due to; on account of | hanabira | h:N2/138 |  |
| ～ば～というものでもない |  | it is not the case that just ~ will do | hanabira | h:N2/139 |  |
| ～べきではない |  | should not; ought not to | hanabira | h:N2/144 |  |
| 別に～ない | べつに～ない | not particularly | Tanos | t:379 | Tanos only |
| ～まい |  | probably not; I will not | hanabira, Tanos | h:N2/145 t:410 | Tanos level N3; hanabira level kept |
| ～まで～て |  | until; to | hanabira | h:N2/146 |  |
| ～ままに |  | as; at the mercy of | hanabira | h:N2/147 |  |
| まんいち |  | in the unlikely event | Tanos | t:409 | Tanos only; also written 万一 |
| ～向け | ～むけ | aimed at; for | hanabira | h:N2/181 |  |
| ～もかまわず |  | without hesitating; without worrying about | hanabira | h:N2/148 |  |
| ～。もっとも～ |  | although; but; however | hanabira | h:N2/23 |  |
| ～も同然だ | ～もどうぜんだ | as good as; virtually; practically | hanabira | h:N2/157 |  |
| ～ものか |  | as if I would!; no way | hanabira | h:N2/149 |  |
| ～ものがある |  | strong impression or feeling | hanabira | h:N2/150 |  |
| ～ものだ |  | it is normal that; should; ought to | hanabira, Tanos | h:N2/151 t:395 | Tanos level N3; hanabira level kept |
| ～ものだから |  | because; since; due to | hanabira, Tanos | h:N2/152 t:454 |  |
| ～ものではない |  | should not; must not | hanabira | h:N2/153 |  |
| ～ものなら |  | if only; if it were possible | hanabira | h:N2/154 |  |
| ～ものの、～ |  | although; but | hanabira, Tanos | h:N2/155 t:462 |  |
| ～も～ば～も～ |  | both…and…; not only…but also… | hanabira | h:N2/156 |  |
| やっぱり |  | as expected; after all | Tanos | t:386 | Tanos only |
| やむをえず |  | unavoidably | Tanos | t:443 | Tanos only |
| ～やら～やら |  | things like…, and so on | hanabira | h:N2/158 |  |
| ゆえに |  | therefore; because of | Tanos | t:406 | Tanos only |
| ～ようがない |  | no way to | hanabira | h:N2/159 | also in hanabira N1 |
| ～。要するに～ | ～。ようするに～ | in short; in a nutshell; to sum up | hanabira | h:N2/24 |  |
| ～ような気がする | ～ようなきがする | have a feeling that | Tanos | t:437 | Tanos only |
| よっぽど |  | very; greatly; must have | Tanos | t:460 | Tanos only |
| ～より仕方がない | ～よりしかたがない | have no choice but to | Tanos | t:450 | Tanos only; synonym of よりほかない (hanabira N2) |
| ～よりほかない |  | have no choice but; cannot do anything but | hanabira | h:N2/160 |  |
| ろくに |  | properly (with neg.) | Tanos | t:448 | Tanos only; near-duplicate of ろくに～ない |
| ろくに～ない |  | not properly; hardly | Tanos | t:397 | Tanos only; near-duplicate of ろくに |
| ～わけがない |  | there is no way that | hanabira | h:N2/161 | also in hanabira N3 |
| ～わけだ |  | it means; no wonder; the reason is | hanabira, Tanos | h:N2/162 t:370 | also in hanabira N3 |
| ～わけではない |  | it does not mean that | hanabira | h:N2/163 | also in hanabira N3 |
| ～わけにはいかない |  | cannot (for social/moral reasons) | hanabira, Tanos | h:N2/164 t:433 | also in hanabira N3 |
| ～をきっかけに |  | triggered by; taking ~ as a chance | hanabira | h:N2/165 |  |
| ～を込めて | ～をこめて | with (feeling); full of | hanabira | h:N2/169 |  |
| ～を頼りに | ～をたよりに | relying on | hanabira | h:N2/171 |  |
| ～を中心に | ～をちゅうしんに | centred on | hanabira | h:N2/167 |  |
| ～を通じて | ～をつうじて | through; throughout; during | hanabira, Tanos | h:N2/170 t:475 |  |
| ～を～として |  | as; in the capacity of; taking something as | hanabira | h:N2/166 |  |
| ～を問わず | ～をとわず | regardless of; irrespective of | hanabira | h:N2/168 |  |
| ～を～にまかせる |  | leave A to B | Tanos | t:468 | Tanos only |
| ～をはじめ |  | starting with; including; not only… but also | hanabira, Tanos | h:N2/28 t:382 | Tanos level N3; hanabira level kept |
| ～をはじめとして |  | starting with; beginning with; including | hanabira | h:N2/29 |  |
| ～をはじめとする～ |  | starting with; including; such as | hanabira | h:N2/30 |  |
| ～をめぐって |  | concerning; over (a dispute) | hanabira | h:N2/31 |  |
| ～をめぐる～ |  | concerning; regarding; pertaining to | hanabira | h:N2/32 |  |
| ～をもとに |  | based on | hanabira | h:N2/33 |  |
| ～をもとにして |  | based on | hanabira | h:N2/34 |  |

## N1

| pattern | reading | meaning | sources | source ids | notes |
|---|---|---|---|---|---|
| ～あっての～ |  | b cannot exist without A; B only exists because of A | hanabira | h:N1/14 |  |
| いつまで～のやら |  | uncertainty regarding duration | hanabira | h:N1/176 |  |
| ～うが～うが |  | no matter how… or; even if… or | hanabira | h:N1/0 |  |
| ～うと～うと |  | whether A or B | hanabira | h:N1/1 |  |
| ～折に | ～おりに | when; at the time of | hanabira | h:N1/239 |  |
| ～限りだ | ～かぎりだ | I feel so ~; as ~ as can be | hanabira | h:N1/244 |  |
| ～限り（は） | ～かぎり（は） | as long as; while this condition is true | hanabira | h:N1/112 | hanabira title: Verbる / Noun(である) + 限り(は) |
| ～かたがた |  | while; and at the same time | hanabira, Tanos | h:N1/15 t:309 |  |
| ～かたわら～ |  | while also; at the same time as | hanabira, Tanos | h:N1/2 t:478 t:289 | Tanos level N2; hanabira level kept |
| ～かと思いきや | ～かとおもいきや | just when I thought; but | hanabira, Tanos | h:N1/178 t:290 |  |
| ～からある |  | at least that many; no less than | hanabira | h:N1/17 |  |
| ～から言わせれば | ～からいわせれば | s point of view | hanabira | h:N1/20 |  |
| ～からする |  | judging from; as much as (amount) | hanabira | h:N1/18 |  |
| ～から～に至るまで | ～から～にいたるまで | from…to; ranging from…to | hanabira, Tanos | h:N1/181 t:470 | Tanos level N2; hanabira level kept |
| ～からの |  | from | hanabira | h:N1/19 |  |
| ～かれ～かれ |  | whether A or B | hanabira | h:N1/3 |  |
| ～がてら |  | while; on the occasion of | hanabira, Tanos | h:N1/113 t:414 t:296 | listed more than once in hanabira N1; Tanos level N2; hanabira level kept |
| ～がてら |  | while…at the same time; on the occasion of; along with | hanabira, Tanos | h:N1/16 t:414 t:296 | listed more than once in hanabira N1; Tanos level N2; hanabira level kept |
| ～が～なら、～も～だ |  | parallel or matching situation | hanabira | h:N1/12 |  |
| ～が早いか | ～がはやいか | as soon as; the moment when | hanabira, Tanos | h:N1/155 t:291 t:317 |  |
| ～がままに |  | just as ~ wants; letting ~ be | hanabira | h:N1/154 |  |
| ～がゆえに |  | because; due to; as a result of | hanabira, Tanos | h:N1/179 t:345 |  |
| ～がゆえの～ |  | because of; due to | hanabira | h:N1/180 |  |
| ～が～られる |  | can; able to | hanabira | h:N1/177 |  |
| ～嫌いがある | ～きらいがある | tend to (bad habit) | hanabira, Tanos | h:N1/175 t:334 |  |
| ～極まりない | ～きわまりない | utterly; extremely; boundlessly | hanabira | h:N1/240 |  |
| ～極まる | ～きわまる | extremely | hanabira, Tanos | h:N1/241 t:327 |  |
| ～くらいなら |  | rather than | hanabira | h:N1/156 |  |
| ～ぐるみ |  | entirely; all together; as a whole group | hanabira | h:N1/21 |  |
| ～こそあれ |  | though there is ~ | hanabira | h:N1/22 |  |
| ～こそ～が |  | it is precisely Noun that | hanabira | h:N1/23 |  |
| ～こそすれ |  | may ~ but never (not ~) | hanabira | h:N1/114 | listed more than once in hanabira N1 |
| ～こそすれ |  | it may be X, but definitely not Y | hanabira | h:N1/24 | listed more than once in hanabira N1 |
| ～こととて |  | since; because | hanabira | h:N1/183 | near-duplicate of ごとき/ごとく |
| ～ことなしに |  | without doing something | hanabira, Tanos | h:N1/157 t:347 |  |
| ～ことのないように |  | so as not to; to avoid | hanabira | h:N1/158 |  |
| ～ごとき/～ごとく |  | like a; as if | hanabira, Tanos | h:N1/25 t:295 |  |
| ～ごとく |  | like; as if | hanabira, Tanos | h:N1/182 t:480 | Tanos level N2; hanabira level kept |
| ～差し支えない | ～さしつかえない | no problem or obstacle | hanabira, Tanos | h:N1/238 t:472 t:324 | Tanos level N2; hanabira level kept |
| ～させられる |  | being forced to do something; being made to do something | hanabira | h:N1/115 |  |
| ～ざるを得ない | ～ざるをえない | cannot but; have no choice but to; forced to | hanabira | h:N1/116 | also in hanabira N2 |
| ～始末だ | ～しまつだ | end up (bad result) | hanabira, Tanos | h:N1/174 t:335 |  |
| ～じゃあるまいし |  | is not | hanabira | h:N1/26 |  |
| ～ずくめ |  | entirely; nothing but | hanabira, Tanos | h:N1/27 t:354 |  |
| ～ずじまい |  | ended up never ~ing | hanabira | h:N1/117 |  |
| ～ずとも |  | even without ~ing | hanabira | h:N1/118 |  |
| ～ずにすんだ |  | was able to do without; managed to avoid | hanabira | h:N1/184 |  |
| ～ずにはおかない |  | cannot help but; will definitely; must do something | hanabira | h:N1/119 |  |
| ～ずにはすまない |  | cannot do without; unavoidable; have to | hanabira | h:N1/120 |  |
| ～前提で | ～ぜんていで | on the assumption that; under the condition of | hanabira | h:N1/111 |  |
| ～そうにない |  | unlikely to | hanabira | h:N1/121 | also in hanabira N2 |
| ～そうもない |  | negative potential | hanabira | h:N1/122 |  |
| ～そばから |  | no sooner ~ than (again) | hanabira | h:N1/123 |  |
| ～たが最後 | ～たがさいご | once; as soon as | hanabira, Tanos | h:N1/124 t:299 |  |
| ～たことにしてください |  | please treat it as if ~ happened | hanabira | h:N1/125 |  |
| ただ～のみ |  | only | Tanos | t:292 | Tanos only |
| ～たところで |  | even if | Tanos | t:310 | Tanos only |
| ～たらきりがない |  | endless or unending cycle once an action is started | hanabira | h:N1/127 |  |
| ～たら最後 | ～たらさいご | once ~, (it is over) | hanabira | h:N1/128 |  |
| ～たら～たで |  | if ~ then (that has its own problem) | hanabira | h:N1/126 |  |
| ～たりとも～ない |  | not even ~; not a single ~ | hanabira, Tanos | h:N1/29 t:333 |  |
| ～足りない | ～たりない | not enough; insufficient | hanabira | h:N1/242 | same pattern as 極まりない |
| ～足る～ | ～たる～ | worthy of; enough to ~ | hanabira, Tanos | h:N1/243 t:306 |  |
| ～たる～ |  | being in the position/state of | hanabira, Tanos | h:N1/30 t:325 |  |
| ～だけではすまない |  | cannot be resolved merely by | hanabira | h:N1/28 |  |
| ～だの～だの |  | things like A, B, etc | hanabira | h:N1/4 |  |
| ～だろうとなかろうと |  | regardless of whether or not | hanabira | h:N1/185 |  |
| ～つ～つ |  | ~ and ~ (alternating) | hanabira | h:N1/129 | also in hanabira N2 |
| ～つもりだ |  | intend to; believe oneself to be | hanabira | h:N1/186 |  |
| ～つもりで |  | with the intention of; planning to | hanabira, Tanos | h:N1/187 t:482 | Tanos level N3; hanabira level kept |
| ～てからというもの |  | ever since | hanabira, Tanos | h:N1/130 t:349 |  |
| ～てこそ |  | only by ~ing | hanabira | h:N1/131 | also in hanabira N2 |
| ～ては |  | whenever X happens, Y happens again | hanabira | h:N1/132 | listed more than once in hanabira N1 |
| ～ては～ |  | every time; whenever | hanabira | h:N1/133 | listed more than once in hanabira N1 |
| ～てまでも |  | even if it means doing; no matter what it takes | hanabira | h:N1/134 |  |
| ～てみせる |  | show by doing; demonstrate; prove by action | hanabira | h:N1/135 |  |
| ～てやまない |  | never cease to | hanabira, Tanos | h:N1/136 t:337 |  |
| ～であれ |  | whatever; even if | Tanos | t:311 | Tanos only; related to であれ～であれ (hanabira N1) |
| ～であれ～であれ |  | whether A or B | hanabira | h:N1/5 |  |
| ～ですら |  | even; as much as | hanabira, Tanos | h:N1/31 t:351 |  |
| ～でなくてなんだろう |  | if not ~, then what is it? | hanabira | h:N1/32 |  |
| ～ではあるまいし |  | it's not as if | hanabira, Tanos | h:N1/33 t:348 |  |
| ～ではすまない |  | will not end with just | hanabira | h:N1/188 |  |
| ～と相まって | ～とあいまって | in combination with; together with; along with | hanabira, Tanos | h:N1/46 t:321 |  |
| ～とあって |  | because (special circumstance) | hanabira, Tanos | h:N1/189 t:307 |  |
| ～とあれば |  | if; when; since | hanabira, Tanos | h:N1/190 t:301 |  |
| ～といい～といい |  | both A and B; not to mention A and also B | hanabira | h:N1/35 |  |
| ～という～ |  | the noun called; the noun that is; a certain | hanabira | h:N1/36 | also in hanabira N3 |
| ～というか～というか |  | whether to call it A or B | hanabira | h:N1/6 |  |
| ～というところだ |  | it's about; roughly | hanabira | h:N1/37 |  |
| ～というもの |  | all ~; any ~ of that kind | hanabira | h:N1/38 |  |
| ～といえども |  | even though; even | hanabira, Tanos | h:N1/191 t:352 |  |
| ～といったところだ |  | at most; as much as; limited to | hanabira | h:N1/39 |  |
| ～といったらありはしない |  | extremely; unbelievable; unsurpassed | hanabira | h:N1/192 |  |
| ～といったらありゃしない |  | you have no idea how | hanabira | h:N1/193 |  |
| ～といったらない |  | extremely; indescribably | hanabira | h:N1/194 |  |
| ～といわず～といわず |  | both A and B; be it A or B | hanabira | h:N1/40 |  |
| ～と言わんばかりに | ～といわんばかりに | as if to say | hanabira | h:N1/210 |  |
| ～と言わんばかりの～ | ～といわんばかりの～ | as if to say; almost says; suggests | hanabira | h:N1/211 |  |
| ～ときたら |  | speaking of; when it comes to | hanabira | h:N1/41 |  |
| ～ときている |  | on top of that; and to top it off | hanabira | h:N1/195 |  |
| ～ときりがない |  | there is no end to | hanabira | h:N1/159 |  |
| ～ところを |  | just when; even though | hanabira, Tanos | h:N1/196 t:314 |  |
| ～とされる |  | is considered; is seen as; is said to be | hanabira | h:N1/197 |  |
| ～としたところで |  | even if; even assuming | hanabira, Tanos | h:N1/198 t:350 |  |
| ～とすると |  | if; when; assuming that | hanabira | h:N1/199 |  |
| ～とすれば |  | if it were the case that; if we assume that | hanabira | h:N1/200 |  |
| ～となったら |  | if it comes to; when it becomes the case that | hanabira | h:N1/201 |  |
| ～となると |  | when it comes to; if it becomes; in the event that | hanabira | h:N1/202 |  |
| ～となれば |  | if it comes to | hanabira | h:N1/203 |  |
| ～とのことだ |  | I was told that | hanabira | h:N1/204 |  |
| ～とはいえ |  | although | hanabira, Tanos | h:N1/205 t:316 |  |
| ～とは比べものにならない | ～とはくらべものにならない | beyond comparison | hanabira | h:N1/42 |  |
| ～とみえて |  | it seems that | hanabira | h:N1/206 |  |
| ～とみられる |  | it is thought that | hanabira | h:N1/207 |  |
| ～とみると |  | when one sees it as; viewed as; considering | hanabira | h:N1/208 |  |
| ～ともあろう～ |  | of all people (someone of status) | hanabira | h:N1/43 |  |
| ～とも～とも |  | either A or B; whether A or B | hanabira | h:N1/7 |  |
| ～ともなく～ |  | without a particular intention; unconsciously; before one knows it | hanabira | h:N1/160 |  |
| ～ともなしに～ |  | without meaning to | hanabira | h:N1/161 |  |
| ～ともなると |  | when it comes to | hanabira, Tanos | h:N1/44 t:302 |  |
| ～ともなれば |  | if it comes to; when; once | hanabira | h:N1/45 |  |
| ～と～を兼ねて | ～と～をかねて | both A and B; doubling as | hanabira | h:N1/34 |  |
| どんなに～うが |  | no matter how much; even if | hanabira | h:N1/209 |  |
| ～ないではおかない |  | cannot help but do; will definitely do; is bound to happen | hanabira | h:N1/137 |  |
| ～ないではすまない |  | cannot end without doing; must do | hanabira, Tanos | h:N1/138 t:341 |  |
| ～ないまでも |  | even if not to the extent of; although not completely | hanabira, Tanos | h:N1/139 t:323 |  |
| ～ないものだろうか |  | is there no way to ~? | hanabira | h:N1/140 |  |
| ～ないものでもない |  | it is not impossible that | hanabira | h:N1/141 |  |
| ～ながらに |  | from birth; while crying; in the old way | hanabira, Tanos | h:N1/212 t:355 |  |
| ～ながらの～ |  | dinner while watching TV | hanabira | h:N1/213 |  |
| ～ながらも |  | even though; despite | hanabira, Tanos | h:N1/214 t:346 |  |
| ～なくして～はない |  | without ~, there is no ~ | hanabira, Tanos | h:N1/47 t:303 |  |
| ～なくはない |  | it is not that ~ cannot | hanabira | h:N1/215 |  |
| ～なくもない |  | not impossible; might as well | hanabira | h:N1/216 |  |
| ～なしでは～ない |  | cannot do without; not possible without | hanabira | h:N1/48 |  |
| ～なしには～ない |  | without; cannot do without; not possible without | hanabira, Tanos | h:N1/49 t:304 |  |
| ～並み | ～なみ | like; as; equivalent to | hanabira | h:N1/110 |  |
| ～ならいざ知らず | ～ならいざしらず | let alone | hanabira | h:N1/50 |  |
| ～ならでは |  | only found in; only possible with | hanabira, Tanos | h:N1/51 t:305 |  |
| ～なら～なりに |  | in its own way (if X) | hanabira | h:N1/217 |  |
| ～なり |  | as soon as; the moment | hanabira, Tanos | h:N1/162 t:293 |  |
| ～なりとも |  | at least; even a little | hanabira | h:N1/53 |  |
| ～なり～なり |  | either A or B; A or B, for example | hanabira | h:N1/52 |  |
| ～にあっては |  | in (situation); for | hanabira | h:N1/55 |  |
| ～にあるまじき～ |  | unfitting; unbecoming; inappropriate | hanabira, Tanos | h:N1/56 t:326 |  |
| ～に至った | ～にいたった | reached the point; led to | hanabira | h:N1/222 |  |
| ～に言わせれば | ～にいわせれば | according to; if you ask; in the opinion of | hanabira | h:N1/67 |  |
| ～に限ったことではない | ～にかぎったことではない | not only; not just | hanabira | h:N1/68 |  |
| ～に限ったことでもない | ～にかぎったことでもない | not limited to; not just; not exclusively | hanabira | h:N1/69 |  |
| ～に限る | ～にかぎる | nothing but; nothing is better than | hanabira, Tanos | h:N1/70 t:466 t:390 | Tanos level N2, N3; hanabira level kept |
| ～にかこつけて |  | using ~ as a pretext | Tanos | t:328 | Tanos only |
| ～に難くない | ～にかたくない | not difficult to ~; not hard to imagine/understand | hanabira, Tanos | h:N1/224 t:330 |  |
| ～に越したことはない | ～にこしたことはない | nothing better than | hanabira, Tanos | h:N1/223 t:400 | Tanos level N2; hanabira level kept |
| ～に先駆けて | ～にさきがけて | ahead of; before; preceding in time | hanabira | h:N1/64 |  |
| ～にして |  | even for; even though; in spite of | hanabira | h:N1/57 |  |
| ～にして初めて | ～にしてはじめて | only when/after… for the first time | hanabira | h:N1/58 |  |
| ～にしろ～にしろ |  | whether it is A or B; regardless of A or B | hanabira | h:N1/8 | also in hanabira N2 |
| ～にすら |  | even; even in; even as | hanabira | h:N1/59 |  |
| ～にせよ～にせよ |  | whether A or B | hanabira | h:N1/9 |  |
| ～に即した～ | ～にそくした～ | in accordance with; based on | hanabira | h:N1/65 |  |
| ～に即して～ | ～にそくして～ | to act in accordance with; in line with; based on | hanabira, Tanos | h:N1/66 t:315 |  |
| ～に堪えない | ～にたえない | unbearable to watch; unbearable to listen to | hanabira, Tanos | h:N1/219 t:312 |  |
| ～に堪える | ～にたえる | worth doing; can stand up to | hanabira | h:N1/220 |  |
| ～に耐える | ～にたえる | endure; withstand; tolerate | hanabira | h:N1/221 |  |
| ～につけ～につけ |  | whether… or; both… and; in either case | hanabira | h:N1/10 | also in hanabira N2 |
| ～にとどまらず～も |  | not only… but also; not limited to… | hanabira | h:N1/163 | listed more than once in hanabira N1 |
| ～にとどまらず～も |  | not only…but also; not stopping at | hanabira | h:N1/60 | listed more than once in hanabira N1 |
| ～にはあたらない |  | there is no need to | hanabira, Tanos | h:N1/164 t:329 |  |
| ～には及ばない | ～にはおよばない | no need to go that far; not necessary | hanabira | h:N1/218 |  |
| ～にひきかえ～は |  | in contrast to; as opposed to | hanabira, Tanos | h:N1/61 t:357 |  |
| ～にも |  | even if one wants to (cannot) | hanabira | h:N1/165 |  |
| ～にもまして |  | even more than; exceeding | hanabira, Tanos | h:N1/62 t:356 |  |
| ～にも～れない |  | cannot ~ even if one wants to | hanabira | h:N1/166 |  |
| ～によらず |  | regardless of | hanabira | h:N1/63 |  |
| ～に～を重ねて | ～に～をかさねて | one after another; pile up | hanabira | h:N1/54 |  |
| ～ぬいた～ |  | thorough(ly done) ~ | hanabira | h:N1/71 |  |
| ～ぬいて |  | minus; except for | hanabira | h:N1/72 |  |
| ～ぬく |  | do to the end; through | hanabira | h:N1/73 |  |
| ～のいかんだ |  | depends on | hanabira, Tanos | h:N1/74 t:320 |  |
| ～のいかんでは |  | depending on | hanabira | h:N1/75 |  |
| ～のいかんにかかわらず |  | regardless of | hanabira | h:N1/76 |  |
| ～のいかんによっては |  | depending on | hanabira | h:N1/77 |  |
| ～のいかんによらず |  | regardless of; irrespective of; no matter | hanabira | h:N1/78 |  |
| ～の至り | ～のいたり | the height of; the extreme of | hanabira | h:N1/84 |  |
| ～の嫌いがある | ～のきらいがある | tend to | hanabira | h:N1/81 | hanabira explanation says "dislike", which is wrong; same point as 嫌いがある |
| ～の極み | ～のきわみ | the height of; utmost | hanabira | h:N1/83 |  |
| ～のことだから |  | knowing ~, (surely) | hanabira | h:N1/80 | also in hanabira N2 |
| ～のごとき～ |  | like; as if | hanabira | h:N1/79 |  |
| ～の手前 | ～のてまえ | out of regard for (in front of) | hanabira | h:N1/82 |  |
| ～のない～ |  | a Noun without (Verb) | hanabira | h:N1/142 |  |
| ～のは～ぐらいのものだ |  | only (Noun) is the case; nothing but (Noun) | hanabira | h:N1/225 |  |
| ～のやら～のやら |  | what with A and B (unsure) | hanabira | h:N1/11 |  |
| ～はいざ知らず | ～はいざしらず | ~ may be one thing, but | hanabira | h:N1/85 |  |
| ～はおろか～すら |  | not to mention ~, even ~ | hanabira | h:N1/86 |  |
| ～はおろか～まで |  | not just A, but even B; let alone A, even B | hanabira | h:N1/87 |  |
| ～はおろか～も |  | not only…but also; not to mention; to say nothing of | hanabira, Tanos | h:N1/88 t:358 |  |
| ～はさておき |  | putting aside; aside from; notwithstanding | hanabira | h:N1/89 |  |
| ～はどうであれ |  | regardless of; no matter how… | hanabira | h:N1/90 |  |
| ～ばきりがない |  | there is no end to it | hanabira | h:N1/143 |  |
| ～ば～ものを |  | if only; had I but | hanabira, Tanos | h:N1/226 t:318 |  |
| ～びた |  | looking or seeming like ~ | hanabira | h:N1/227 |  |
| ～びる |  | to appear/to become ~ | hanabira | h:N1/228 |  |
| ～ぶった |  | acted/pretended like ~; hit/bashed | hanabira | h:N1/229 |  |
| ～ぶって |  | acting/pretending to be ~ | hanabira | h:N1/230 |  |
| ～ぶり |  | for the first time in (period); manner | hanabira | h:N1/231 |  |
| ～ぶる |  | act like; pretend to be | hanabira | h:N1/232 |  |
| ～べからざる～ |  | must not; should not | hanabira | h:N1/167 |  |
| ～べからず |  | must not do; should not do | hanabira, Tanos | h:N1/168 t:331 |  |
| ～べく |  | in order to; for the purpose of | hanabira, Tanos | h:N1/169 t:308 |  |
| ～べくもない |  | there is no way to | hanabira | h:N1/170 |  |
| ～までだ |  | no more than | hanabira | h:N1/233 |  |
| ～までもない |  | there is no need to | hanabira | h:N1/171 |  |
| ～まみれ |  | covered in | hanabira, Tanos | h:N1/91 t:300 |  |
| ～めく |  | show signs of; -ish | Tanos | t:288 | Tanos only |
| ～も相まって | ～もあいまって | combined with | hanabira | h:N1/94 |  |
| ～も兼ねて | ～もかねて | as well as; also; at the same time | hanabira | h:N1/93 |  |
| ～もさることながら～も |  | not only… but also | hanabira | h:N1/92 |  |
| ～もしないで |  | without even doing | hanabira | h:N1/144 |  |
| ～も～なら、～も～だ |  | highlights two parallel facts or characteristics | hanabira | h:N1/13 |  |
| ～もなんでもない |  | not ~ at all (dismissive) | hanabira | h:N1/234 |  |
| ～ものとして |  | assuming; under the assumption that | hanabira | h:N1/235 |  |
| ～ものとする |  | shall be regarded as | hanabira | h:N1/172 |  |
| ～や否や | ～やいなや | as soon as; the moment | hanabira, Tanos | h:N1/173 t:294 |  |
| ～やしない |  | I would never; no way I would | hanabira | h:N1/145 |  |
| ～よう |  | the way/manner of doing something; in order to / so that / try to | hanabira | h:N1/146 |  |
| ～ようか～まいか |  | should I do it or not? | hanabira | h:N1/147 |  |
| ～ようが |  | no matter how | Tanos | t:319 | Tanos only; related to うが～うが, ようが～まいが (hanabira N1) |
| ～ようがない |  | no way to do something; impossible to do | hanabira | h:N1/149 | also in hanabira N2 |
| ～ようが～るまいが |  | whether or not; no matter if something happens or not | hanabira | h:N1/148 |  |
| ～ようと～まいと |  | whether one ~ or not | hanabira | h:N1/150 |  |
| ～ようにも |  | even if one wants to (cannot) | hanabira | h:N1/151 |  |
| ～ようにも～れない |  | cannot ~ even if one wants to | hanabira | h:N1/152 |  |
| ～ようもない |  | there is no way to | hanabira | h:N1/153 |  |
| ～をおいて他に～ない | ～をおいてほかに～ない | no one/nothing but ~ | hanabira | h:N1/95 |  |
| ～をおして |  | in spite of; pushing through | Tanos | t:343 | Tanos only |
| ～を限りに | ～をかぎりに | as of; with; from | hanabira, Tanos | h:N1/109 t:313 |  |
| ～を皮切りにして | ～をかわきりにして | starting with; Beginning with | hanabira | h:N1/105 | near-duplicate of を皮切りに/を皮切りにして |
| ～を皮切りに/を皮切りにして | ～をかわきりに/をかわきりにして | starting with; beginning with | hanabira, Tanos | h:N1/104 t:297 |  |
| ～を機にして | ～をきにして | taking ~ as an opportunity | hanabira | h:N1/103 |  |
| ～を禁じ得ない | ～をきんじえない | cannot help but do; inevitable | hanabira, Tanos | h:N1/106 t:332 |  |
| ～を境にして | ～をさかいにして | as a turning point; since (time); from (time) on | hanabira | h:N1/102 |  |
| ～を前提として | ～をぜんていとして | on the assumption of; based on | hanabira | h:N1/100 |  |
| ～を前提にして | ～をぜんていにして | on the assumption of | hanabira | h:N1/101 |  |
| ～を踏まえて | ～をふまえて | based on; in light of | hanabira, Tanos | h:N1/108 t:342 |  |
| ～を経て | ～をへて | through; via | hanabira, Tanos | h:N1/107 t:344 |  |
| ～をもって |  | with; by means of; at | hanabira, Tanos | h:N1/96 t:298 |  |
| ～をものともせずに |  | without being fazed by something | hanabira | h:N1/97 |  |
| ～を余儀なくされる | ～をよぎなくされる | to be compelled; to be obliged | hanabira, Tanos | h:N1/99 t:336 |  |
| ～をよそに |  | ignoring; in spite of | hanabira, Tanos | h:N1/98 t:322 |  |
| ～んがために |  | in order to; for the sake of | hanabira | h:N1/236 |  |
| ～んばかりに |  | as though about to ~; as if to say ~ | hanabira | h:N1/237 |  |
