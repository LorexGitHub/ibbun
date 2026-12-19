# N3–N1 Grammar Points: decisions on the open doubts

Resolves the doubts listed in [#490](https://github.com/LorexGitHub/ibbun/issues/490) against [the N3–N1 list](n3-n1-grammar-points.md) (644 rows, built from hanabira and Tanos). Source ids (`h:N3/111`, `t:452`) are the list's. Terms follow [CONTEXT.md](../../CONTEXT.md). Nothing here was generated; it is a reviewer's call, made on 2026-12-19, and the owner can overrule any row.

## Rule for patterns hanabira lists at two levels

The list flags 27 patterns that hanabira lists at two levels (54 rows). 26 are real pairs: 18 at N3 and N2, 7 at N2 and N1, 1 at N3 and N1. The 27th, つつ and つ～つ, is a false pair; the build matched them after dropping the `～`. One Grammar Point per meaning ([grammar-points.md](../grammar-points.md#one-grammar-point-per-meaning)) means each pattern keeps one row, unless the two rows teach different meanings.

1. If Tanos lists the pattern at one of the two levels, keep that level's row. Tanos is the only independent evidence.
2. Otherwise keep the lower level. A Learner meets the pattern earlier, and an Editorial Level Candidate can still move it ([jlpt-levels.md](../jlpt-levels.md)).
3. The row that is not kept is retired. Its hanabira Sentences were written for the same pattern, so they are linked to the kept point first (see [Applying the decisions](#applying-the-decisions)).

| pattern | keep | retire | why |
|---|---|---|---|
| うちに | N3 h:N3/1 | N2 h:N2/39 | rule 2 |
| から～にかけて | N3 h:N3/7 | N2 h:N2/54 | rule 2 |
| くせに | N2 h:N2/58 | N3 h:N3/10 | rule 1: Tanos N2 (t:403) |
| ことになっている | N3 h:N3/17 | N2 h:N2/61 | rule 2 |
| たところ | N3 h:N3/35 | N2 h:N2/70 | rule 2 |
| たとたん | N3 h:N3/36 | N2 h:N2/71 | rule 2 |
| っぱなし | N3 h:N3/43 | N2 h:N2/76 | rule 2: Tanos N1 (t:353) matches neither row |
| というのは | N3 h:N3/57 | N2 h:N2/21 | rule 2 |
| とおり | N3 h:N3/60 | N2 h:N2/92 | rule 2 |
| としたら | N3 h:N3/65 | N2 h:N2/97 | rule 1: Tanos N3 (t:394) |
| ないことはない | N3 h:N3/69 | N2 h:N2/101 | rule 2 |
| において | N3 h:N3/74 | N2 h:N2/106 | rule 1: Tanos N3 (t:477) |
| に対して | N3 h:N3/82 | N2 h:N2/122 | rule 2 |
| ばかりか～も | N3 h:N3/87 | N2 h:N2/136 | rule 2 |
| わけがない | N3 h:N3/120 | N2 h:N2/161 | rule 2 |
| わけだ | N2 h:N2/162 | N3 h:N3/121 | rule 1: Tanos N2 (t:370) |
| わけではない | N3 h:N3/122 | N2 h:N2/163 | rule 2 |
| わけにはいかない | N2 h:N2/164 | N3 h:N3/123 | rule 1: Tanos N2 (t:433) |
| ざるを得ない | N2 h:N2/63 | N1 h:N1/116 | rule 2 |
| そうにない | N2 h:N2/65 | N1 h:N1/121 | rule 2 |
| てこそ | N2 h:N2/81 | N1 h:N1/131 | rule 2 |
| にしろ～にしろ | N2 h:N2/111 | N1 h:N1/8 | rule 2 |
| につけ～につけ | N2 h:N2/112 | N1 h:N1/10 | rule 2 |
| のことだから | N2 h:N2/27 | N1 h:N1/80 | rule 2 |
| ようがない | N2 h:N2/159 | N1 h:N1/149 | rule 2 |
| つつ h:N2/74 / つ～つ h:N1/129 | keep both | none | "while; although" versus "~ and ~ alternating": different patterns, not a pair |
| という～ | N3 h:N3/53 | N1 h:N1/36 | rule 2: the N3 row already glosses "called", the N1 row's meaning |

## Near-duplicates inside one level

| rows | decision | why |
|---|---|---|
| ように at N3: h:N3/111 (+ t:452), h:N3/112, h:N3/113 | Keep h:N3/112 (purpose) and h:N3/113 (like). Retire h:N3/111. Tanos t:452 merges into h:N3/112. | "so that" and "like" are two Grammar Points; h:N3/111 mixes them. |
| めったに～ない h:N3/103, めったにない h:N3/104 | Keep h:N3/103, retire h:N3/104. | Same pattern, same meaning. |
| がてら at N1: h:N1/16, h:N1/113 | Keep h:N1/16 (fuller gloss), retire h:N1/113. | Same pattern, same meaning. |
| こそすれ at N1: h:N1/24, h:N1/114 | Keep h:N1/24, retire h:N1/114. | Same pattern, same meaning. |
| ては at N1: h:N1/132, h:N1/133 | Keep h:N1/133, retire h:N1/132. | Both glosses are "whenever X, Y again"; h:N1/133 is the plain form. |
| にとどまらず～も at N1: h:N1/60, h:N1/163 | Keep h:N1/60, retire h:N1/163. | Same pattern, same meaning. |
| を皮切りにして h:N1/105, を皮切りに/を皮切りにして h:N1/104 | Keep h:N1/104, retire h:N1/105. | The retired row is a form of the kept one. |
| こととて h:N1/183, ごとき/ごとく h:N1/25, ごとく h:N1/182 | Keep h:N1/183 and h:N1/25. Retire h:N1/182; Tanos t:480 merges into h:N1/25. | こととて ("since") is not a near-duplicate of ごとき ("like"); the list's flag was wrong. h:N1/182 repeats h:N1/25. |
| ろくに t:448, ろくに～ない t:397 (N2, Tanos only) | Keep t:397, retire t:448. | ろくに only occurs with a negative. |
| というわけではない t:376 (N2, Tanos only) | Merge into わけではない h:N2/163 (kept N3 row: h:N3/122). | A form of the same point. |
| ないうちに t:455 (N3, Tanos only) | Keep as its own point. | It differs from うちに in meaning ("before it happens"), as the list says in its gloss. |

That retires 26 rows from the level pairs and 10 from the near-duplicates: 36 of 644, so 608 rows go to generation. The issue counted 20 near-duplicates. The list's notes flag 9 and an exact-pattern search of the same level finds 6 pairs, which overlap; the other rows the issue counted were not identifiable from the list, so any left over surface in grammar-fields review.

## Pairs kept apart on purpose

All three stay as two Grammar Points each:

| pair | why |
|---|---|
| しか～ない (t:369, N2) / しかない (h:N3/22) | "only, with a negative" versus "no choice but". The list already holds t:369 out of the merge. |
| にあたる (t:372) / にあたり (h:N2/105) | "correspond to" versus "at the time of". |
| であれ (t:311) / であれ～であれ (h:N1/5) | "even if it is X" versus "whether A or B". |

## Gloss spot-check

The check read all 568 hanabira glosses and all 76 Tanos-only glosses in the list.

- The issue's example, の嫌いがある, is already "tend to" in the list (h:N1/81, h:N1/175). The list's glosses are cut down by the build scripts, so the raw hanabira text may still say "dislike"; generation must not copy hanabira's `short_explanation` for that point.
- Wrong or garbled hanabira glosses, to correct in the point's English meaning during grammar-fields (the generator writes the meaning, so the reviewer should reject a draft that repeats them):

| row | list says | should say |
|---|---|---|
| ～くらい～は～ない h:N3/12 | at least; the least; no less than | nothing is as ~ as ~ |
| ～じゃあるまいし h:N1/26 | is not | it is not as if; you are not ~, so |
| ～から言わせれば h:N1/20 | s point of view | if you ask ~; in ~'s view |
| ～ならいざ知らず h:N1/50 | let alone | I do not know about ~, but |
| ～そうもない h:N1/122 | negative potential | does not look like it will |
| ～ながらの～ h:N1/213 | dinner while watching TV | in the way it has been; as ~ |
| ～だものだ h:N3/38 | (it is) because; that is how it is | check the title: it reads as a typo for ～ものだ |
| ～にして h:N1/57 | even for; even though; in spite of | at (the age, stage of) ~; only at ~ |

- The 76 Tanos-only glosses held up. They are short and plain; the weakest are せっかく ("with trouble; since ~ specially") and ～には～の～がある, which should be regenerated from the pattern rather than trusted.
- Many Tanos-only entries are adverbs (さらに, すでに, むしろ, いよいよ, ゆえに, および). They stay seeded, since generation runs on the seeded points; if the owner wants them out of the Study Item set, that is a separate decision.

## Tanos levels

- Tanos N3 is an estimate and its N2 is the old level 2, so a Tanos level never overrides hanabira's. The seeded List Level Candidate rule already says so ([grammar-points.md](../grammar-points.md#jlpt-level)); the merge adds Tanos's level as a second candidate, and a reviewer sees both.
- 28 rows carry a Tanos level that differs from hanabira's. The tables above use a Tanos level only to choose between two hanabira rows (rule 1).

## Applying the decisions

- The 36 retirements are hanabira-only duplicates. The `merge_proposal` kind matches hanabira to Tanos only ([merge.ts](../../slices/content-generation/kinds/proposals/merge.ts)), and only a Tanos point is retired on approval ([proposals/index.ts](../../slices/content-approval/rubrics/proposals/index.ts)). There is no path today that retires one hanabira point in favour of another or moves its Sentences. That needs its own issue before the N3 run starts, or the retired rows get generated like any other.
- Until it exists, the retired rows can be skipped by not requesting grammar-fields for them. They stay `draft` and out of the Learning Path.
