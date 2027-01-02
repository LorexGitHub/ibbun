import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { patternOf } from "@ibbun/content-graph/pattern";
import { matchRule, type RecordTable } from "@ibbun/content-graph/authoring";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { publishHanabira } from "./publish.ts";
import { hanabiraRules, type Rules } from "./rules.ts";
import { hanabiraReview, parseReview } from "./review.ts";
import { seedGrammar, type SeedPoint } from "./seed.ts";

import type { Authoring, Decision } from "@ibbun/content-graph/authoring";

const decideNow = async (a: Authoring, decision: Omit<Decision, "expectedVersion">) => a.decide({ ...decision, expectedVersion: await a.version(decision.recordId) });

const SUSHI = "寿司が一番好きです。";
const RIVER = "川が一番長いです。";
const UNREAD = "山が一番高いです。";

const review = parseReview([
  { key: "N5:0", title: "N5:0", examples: { "寿司が【一番】好きです。": "いちばん", "川が【一番】長いです。": "いちばん" } },
  { key: "N5:1", sameAs: "N5:0" },
  { key: "N1:9", title: "N1:9", examples: { "ない【文】。": "ぶん" } },
  { key: "N1:8", sameAs: "N5:0" },
]);

const point = (key: string, texts: string[]): SeedPoint => ({
  key,
  level: "N5",
  title: key,
  meaning: "the most",
  notes: "A long note.",
  formation: [],
  examples: texts.map((text) => ({ text, translationEn: "x", tokens: [{ surface: text, reading: "", lemma: text, partOfSpeech: ["名詞"], conjugationForm: null, start: 0, end: text.length }] })),
});

const world = async () => {
  const graph = emptyGraph();
  const authoring = createFakeAuthoring(graph);
  const points = [point("N5:0", [SUSHI, RIVER, UNREAD]), point("N5:1", [SUSHI]), point("N5:2", [SUSHI])];
  await seedGrammar((work) => work(authoring), { hanabira: { version: "c", points }, tanos: { version: "2020", points: [] } });
  const idOf = (key: string) => graph.sourceKey.find((k) => k.upstreamKey === key)!.recordId;
  const sentenceOf = (text: string, key = "N5:0") => {
    const link = graph.sentenceDemonstratesGrammar.find((l) => l.grammarPointId === idOf(key) && graph.sentence.some((s) => s.id === l.sentenceId && s.text === text))!;
    return { link, sentence: graph.sentence.find((s) => s.id === link.sentenceId)! };
  };
  const supervise = (recordTable: RecordTable, recordId: string, outcome: "approved" | "rejected") => decideNow(authoring, { recordTable, recordId, outcome, decider: { kind: "supervisor" } });
  const item = (key: string) => graph.studyItem.find((i) => i.id === idOf(key))!;
  return { graph, authoring, idOf, item, sentenceOf, supervise, publish: (rules: Rules = new Map(), reviewed = review) => publishHanabira({ authoring, transact: (work) => work(authoring) }, reviewed, rules) };
};

describe("publishHanabira", () => {
  it("publishes a reviewed sentence as an Example with one accepted answer, credited to hanabira", async () => {
    const w = await world();
    expect(await w.publish()).toEqual({ points: 1, examples: 2, corrected: 0, retired: 1, rules: 0, unmatched: [] });
    const { sentence, link } = w.sentenceOf(SUSHI);
    const example = w.graph.example.find((e) => e.sentenceId === sentence.id)!;
    expect(example).toMatchObject({ studyItemId: w.idOf("N5:0"), spanStart: 3, spanEnd: 5, hint: "the most", comprehensionQuestion: null, targetSenseId: null, approval: "approved", provenanceId: sentence.provenanceId });
    expect(w.graph.exampleAnswer.filter((a) => a.exampleId === example.id)).toMatchObject([{ kind: "accepted", written: "一番", reading: "いちばん", message: null, approval: "approved" }]);
    expect(sentence.approval).toBe("approved");
    expect(link).toMatchObject({ spanStart: 3, spanEnd: 5, approval: "approved" });
  });

  it("approves the Grammar Point and its list level, so it can be studied", async () => {
    const w = await world();
    await w.publish();
    expect(w.item("N5:0").approval).toBe("approved");
    expect(w.graph.levelCandidate.find((c) => c.studyItemId === w.idOf("N5:0"))?.approval).toBe("approved");
    expect(await w.authoring.isSuspended(w.idOf("N5:0"))).toBe(false);
  });

  it("records each approval as derived from the review", async () => {
    const w = await world();
    await w.publish();
    expect(w.graph.approvalDecision.length).toBeGreaterThan(0);
    expect(w.graph.approvalDecision.every((d) => d.decider.kind === "derived" && d.decider.process === "hanabira-review")).toBe(true);
  });

  it("leaves a sentence nobody reviewed, and a point the review does not name, as drafts", async () => {
    const w = await world();
    await w.publish();
    const { sentence, link } = w.sentenceOf(UNREAD);
    expect([sentence.approval, link.approval]).toEqual(["draft", "draft"]);
    expect(w.graph.example.some((e) => e.sentenceId === sentence.id)).toBe(false);
    expect(w.item("N5:2")).toMatchObject({ approval: "draft", retired: false });
  });

  it("retires a repeat once the point it repeats has an Example, and not before", async () => {
    const w = await world();
    await w.supervise("studyItem", w.idOf("N5:0"), "rejected");
    expect(await w.publish()).toEqual({ points: 0, examples: 0, corrected: 0, retired: 0, rules: 0, unmatched: [] });
    expect(w.item("N5:1").retired).toBe(false);
    await w.supervise("studyItem", w.idOf("N5:0"), "approved");
    expect(await w.publish()).toEqual({ points: 1, examples: 2, corrected: 0, retired: 1, rules: 0, unmatched: [] });
    expect(w.item("N5:1").retired).toBe(true);
  });

  it("retires a repeat when the kept point has a single Example", async () => {
    const w = await world();
    await w.supervise("sentence", w.sentenceOf(RIVER).sentence.id, "rejected");
    expect(await w.publish()).toEqual({ points: 1, examples: 1, corrected: 0, retired: 1, rules: 0, unmatched: [] });
  });

  it("overrides the reviewer agent but never the supervisor", async () => {
    const w = await world();
    const reviewer = { kind: "reviewer", model: "m", rubricVersion: "1" } as const;
    await decideNow(w.authoring, { recordTable: "sentenceDemonstratesGrammar", recordId: w.sentenceOf(SUSHI).link.id, outcome: "rejected", decider: reviewer });
    await w.supervise("sentence", w.sentenceOf(RIVER).sentence.id, "rejected");
    await w.supervise("studyItem", w.idOf("N5:1"), "approved");
    expect(await w.publish()).toEqual({ points: 1, examples: 1, corrected: 0, retired: 0, rules: 0, unmatched: [] });
    expect(w.sentenceOf(SUSHI).link.approval).toBe("approved");
    expect(w.sentenceOf(RIVER).sentence.approval).toBe("rejected");
    expect(w.item("N5:1")).toMatchObject({ approval: "approved", retired: false });
  });

  it("keeps a link the supervisor rejected", async () => {
    const w = await world();
    await w.supervise("sentenceDemonstratesGrammar", w.sentenceOf(SUSHI).link.id, "rejected");
    expect((await w.publish()).examples).toBe(1);
    expect(w.sentenceOf(SUSHI).link).toMatchObject({ approval: "rejected", spanStart: 0 });
  });

  it("changes nothing the second time, even after an Example it published was retired", async () => {
    const w = await world();
    await w.publish();
    await decideNow(w.authoring, { recordTable: "example", recordId: w.graph.example[0]!.id, outcome: "retired", decider: { kind: "supervisor" } });
    const before = structuredClone(w.graph);
    expect(await w.publish()).toEqual({ points: 0, examples: 0, corrected: 0, retired: 0, rules: 0, unmatched: [] });
    expect(w.graph).toEqual(before);
  });

  it("adds no new decision on a point that was approved already", async () => {
    const w = await world();
    await w.supervise("studyItem", w.idOf("N5:0"), "approved");
    await w.publish();
    expect(await w.authoring.decisions(w.idOf("N5:0"))).toHaveLength(1);
  });

  it("closes the suspended entries of points that now have an Example, and only those", async () => {
    const w = await world();
    await w.authoring.checkSuspension(w.idOf("N5:0"));
    await w.authoring.checkSuspension(w.idOf("N5:2"));
    await w.authoring.enqueue({ reason: "suspended" });
    await w.publish();
    expect((await w.authoring.queue({ reason: "suspended" })).map((e) => e.recordId).sort()).toEqual([null, w.idOf("N5:2")].sort());
  });

  it("publishes hanabira's own sentence, not a generated one with the same text", async () => {
    const w = await world();
    const { sentence, link } = w.sentenceOf(SUSHI);
    const [id, provenanceId] = [randomUUID(), randomUUID()];
    w.graph.sentence.unshift({ ...sentence, id, provenanceId });
    w.graph.sentenceDemonstratesGrammar.unshift({ ...link, id: randomUUID(), sentenceId: id, provenanceId });
    expect((await w.publish()).examples).toBe(2);
    expect(w.graph.example.some((e) => e.sentenceId === id)).toBe(false);
  });

  it("skips a point that was retired", async () => {
    const w = await world();
    w.item("N5:0").retired = true;
    expect(await w.publish()).toEqual({ points: 0, examples: 0, corrected: 0, retired: 0, rules: 0, unmatched: [] });
  });
});

describe("publishHanabira after the review moved a blank", () => {
  const moved = parseReview([{ key: "N5:0", title: "N5:0", examples: { "寿司が【一番好き】です。": "いちばんすき", "川が【一番】長いです。": "いちばん" } }]);
  const published = async () => {
    const w = await world();
    await w.publish();
    const { sentence, link } = w.sentenceOf(SUSHI);
    const example = w.graph.example.find((e) => e.sentenceId === sentence.id)!;
    const answers = () => w.graph.exampleAnswer.filter((a) => a.exampleId === example.id);
    return { ...w, link: () => w.graph.sentenceDemonstratesGrammar.find((l) => l.id === link.id)!, example: () => w.graph.example.find((e) => e.id === example.id)!, answers, correct: () => w.publish(new Map(), moved) };
  };

  it("moves the gap, the link and the accepted answer of the same Example, so its Reviews go on", async () => {
    const w = await published();
    const [example, answers, link] = structuredClone([w.example(), w.answers(), w.link()] as const);
    expect(await w.correct()).toEqual({ points: 0, examples: 0, corrected: 1, retired: 0, rules: 0, unmatched: [] });
    expect(w.example()).toEqual({ ...example, spanStart: 3, spanEnd: 7 });
    expect(w.answers()).toEqual([{ ...answers[0], written: "一番好き", reading: "いちばんすき" }]);
    expect(w.link()).toEqual({ ...link, spanStart: 3, spanEnd: 7 });
    expect(w.graph.example).toHaveLength(2);
  });

  it("changes nothing the second time", async () => {
    const w = await published();
    await w.correct();
    const before = structuredClone(w.graph);
    expect(await w.correct()).toMatchObject({ corrected: 0 });
    expect(w.graph).toEqual(before);
  });

  it("corrects an answer whose reading alone changed", async () => {
    const w = await published();
    const reread = parseReview([{ key: "N5:0", title: "N5:0", examples: { "寿司が【一番】好きです。": "いっちばん" } }]);
    expect(await w.publish(new Map(), reread)).toMatchObject({ corrected: 1 });
    expect(w.answers()).toMatchObject([{ written: "一番", reading: "いっちばん" }]);
  });

  it("keeps the other answers of the Example", async () => {
    const w = await published();
    const alternate = { ...w.answers()[0]!, id: randomUUID(), kind: "alternate" as const, written: "最も", reading: "もっとも" };
    const accepted = { ...w.answers()[0]!, id: randomUUID(), written: "いちばーん", reading: "いちばーん" };
    w.graph.exampleAnswer.push(alternate, accepted);
    await w.correct();
    expect(w.answers().slice(1)).toEqual([alternate, accepted]);
  });

  it.each(["example", "exampleAnswer", "sentenceDemonstratesGrammar", "sentence"] as const)("leaves an Example alone once the supervisor approved its %s", async (table) => {
    const w = await published();
    const ids = { example: w.example().id, exampleAnswer: w.answers()[0]!.id, sentenceDemonstratesGrammar: w.link().id, sentence: w.example().sentenceId };
    await w.supervise(table, ids[table], "approved");
    expect(await w.correct()).toMatchObject({ corrected: 0 });
    expect(w.example()).toMatchObject({ spanStart: 3, spanEnd: 5 });
  });

  it("leaves a Retired Example as it was", async () => {
    const w = await published();
    await decideNow(w.authoring, { recordTable: "example", recordId: w.example().id, outcome: "retired", decider: { kind: "reviewer", model: "m", rubricVersion: "1" } });
    expect(await w.correct()).toMatchObject({ corrected: 0 });
    expect(w.example().spanEnd).toBe(5);
  });
});

describe("parseReview", () => {
  it.each([
    ["a key that is not a hanabira key", [{ key: "N6:1", sameAs: "N5:0" }]],
    ["a key that is there twice", [{ key: "N5:1", sameAs: "N5:0" }, { key: "N5:1", sameAs: "N5:2" }]],
    ["a sentence with no blank", [{ key: "N5:1", title: "N5:1", examples: { "寿司。": "すし" } }]],
    ["a sentence with two blanks", [{ key: "N5:1", title: "N5:1", examples: { "【寿司】が【好き】。": "すし" } }]],
    ["a reading with Kanji", [{ key: "N5:1", title: "N5:1", examples: { "【寿司】。": "寿司" } }]],
    ["a point with no title", [{ key: "N5:1", examples: { "【寿司】。": "すし" } }]],
    ["an empty title", [{ key: "N5:1", title: " ", examples: { "【寿司】。": "すし" } }]],
    ["an unknown field", [{ key: "N5:1", sameAs: "N5:0", note: randomUUID() }]],
  ])("refuses %s", (_, value) => {
    expect(() => parseReview(value)).toThrow("the hanabira review");
  });
});

describe("the committed hanabira review", () => {
  const { titles, examples, repeats } = hanabiraReview();
  const marked = [...examples].flatMap(([key, texts]) =>
    [...texts].map(([text, { spanStart, blank }]) => ({ key, before: text.slice(0, spanStart), blank, after: text.slice(spanStart + blank.length) })),
  );

  const repeatedEnd = (card: string, after: string) => {
    const end = card.split("〜").at(-1)!;
    return [...end].map((_, at) => end.slice(at)).find((ending) => after.startsWith(ending));
  };

  it.each([
    ["くないです", "です。", "です"],
    ["くないです", "。", undefined],
    ["しか〜ない", "ない。", "ない"],
    ["くらい〜は〜ない", "は解決しない。", undefined],
  ])("finds what %s repeats before %s", (card, after, repeated) => expect(repeatedEnd(card, after)).toBe(repeated));

  const CORRECT_REPEATS = new Map([
    ["N4:6 この店にはビール【しか】ない。", "the card is しか〜ない, and this ない is its second half"],
    ["N1:95 この問題を解決できるのは彼【をおいて他に】いない。", "the い belongs to いない, the second half of をおいて他に〜ない"],
  ]);

  it("never repeats the end of the card after the gap, except where that is correct Japanese", () => {
    const repeated = marked.filter(({ key, after }) => repeatedEnd(patternOf(titles.get(key)!), after));
    expect(repeated.map(({ key, before, blank, after }) => `${key} ${before}【${blank}】${after}`).sort()).toEqual([...CORRECT_REPEATS.keys()].sort());
  });

  const repeatedStart = (card: string, before: string) => {
    const start = card.split("〜")[0]!;
    return [...start].map((_, at) => start.slice(0, at + 1)).findLast((opening) => before.endsWith(opening));
  };

  it.each([
    ["がいちばん", "寿司が", "が"],
    ["させてください", "練習させ", "させ"],
    ["も〜ば〜も", "値段も", "も"],
    ["も〜ば〜も", "値段ば", undefined],
    ["がいちばん", "クラスで", undefined],
  ])("finds what %s repeats after %s", (card, before, repeated) => expect(repeatedStart(card, before)).toBe(repeated));

  const CORRECT_STARTS = new Map([
    ["N2:45 駅に着くか着か【ないかのうちに】、雨が降り出した。", "the か belongs to the verb 着か"],
    ["N2:156 このレストランは値段も【安ければ】味もいい。", "the も is the first part of ～も～ば～も～"],
    ["N2:156 人生には楽しい時も【あれば】辛い時もある。", "the も is the first part of ～も～ば～も～"],
    ["N2:156 彼は勉強も【できれば】スポーツもできる。", "the も is the first part of ～も～ば～も～"],
    ["N2:156 彼女はピアノも【弾けば】ギターも弾く。", "the も is the first part of ～も～ば～も～"],
    ["N1:156 一人で行く【くらいなら】、家にいるほうがましです。", "the く belongs to the verb 行く"],
    ["N1:177 彼女は日本語が【話せる】。", "the point teaches the potential verb, and the が before it marks what she can speak"],
    ["N4:25 雨が降った【ために】、試合が中止されました。", "the た belongs to the verb 降った"],
  ]);

  it("never repeats the start of the card before the gap, except where that is correct Japanese", () => {
    const repeated = marked.filter(({ key, before }) => repeatedStart(patternOf(titles.get(key)!), before));
    expect(repeated.map(({ key, before, blank, after }) => `${key} ${before}【${blank}】${after}`).sort()).toEqual([...CORRECT_STARTS.keys()].sort());
  });

  it("gives い-Adjective くないです (N5:15) a gap its card fits", () => {
    const filled = marked.filter(({ key, blank }) => key === "N5:15" && blank !== "くありません").map(({ before, after }) => before + patternOf(titles.get("N5:15")!) + after);
    expect(filled).toEqual(["このピザは美味しくないです。", "この部屋は広くないです。", "彼の意見は面白くないです。"]);
  });

  it("covers every JLPT level", () => {
    const levels = [...examples.keys()].map((key) => key.slice(0, 2));
    expect([...new Set(levels)].sort()).toEqual(["N1", "N2", "N3", "N4", "N5"]);
  });

  it("points each repeat at a point with Examples", () => {
    expect([...repeats].filter(([, kept]) => !examples.get(kept)?.size)).toEqual([]);
  });

  it("gives a kana-only blank its own kana as the reading", () => {
    const blanks = [...examples.values()].flatMap((texts) => [...texts.values()]);
    expect(blanks.filter((b) => /^[ぁ-ゖー]+$/u.test(b.blank) && b.blank !== b.reading)).toEqual([]);
  });
});

describe("publishHanabira and Matcher Rules", () => {
  const fits: Rules = new Map([["N5:0", { pattern: [{ endsWith: "です。" }] }]]);
  const pointOf = (w: Awaited<ReturnType<typeof world>>, key = "N5:0") => w.graph.grammarPoint.find((p) => p.studyItemId === w.idOf(key))!;

  it("gives a published point the rule kept under its source key and changes no other field", async () => {
    const w = await world();
    const before = { ...pointOf(w) };
    expect(await w.publish(fits)).toMatchObject({ rules: 1, unmatched: [] });
    expect(pointOf(w)).toEqual({ ...before, matcherRule: fits.get("N5:0") });
  });

  it("gives an already published point its rule on a later run", async () => {
    const w = await world();
    await w.publish();
    expect(await w.publish(fits)).toMatchObject({ examples: 0, rules: 1 });
    expect(pointOf(w).matcherRule).toEqual(fits.get("N5:0"));
  });

  it("keeps a rule a point already has", async () => {
    const w = await world();
    const own = { pattern: [{ lemma: "一番" }] };
    pointOf(w).matcherRule = own;
    expect(await w.publish(fits)).toMatchObject({ rules: 0, unmatched: [] });
    expect(pointOf(w).matcherRule).toEqual(own);
  });

  it("reports, and does not set, a rule that misses one of the point's approved Sentences", async () => {
    const w = await world();
    const misses: Rules = new Map([["N5:0", { pattern: [{ endsWith: "好きです。" }] }]]);
    expect(await w.publish(misses)).toMatchObject({ rules: 0, unmatched: ["N5:0"] });
    expect(pointOf(w).matcherRule).toBeNull();
  });

  it("sets no rule on a point that is not studyable", async () => {
    const w = await world();
    expect(await w.publish(new Map([["N5:2", fits.get("N5:0")!]]))).toMatchObject({ rules: 0, unmatched: [] });
    expect(pointOf(w, "N5:2").matcherRule).toBeNull();
  });
});

describe("the hanabira Matcher Rules", () => {
  it("has a rule for every reviewed Grammar Point and for no other", () => {
    expect([...hanabiraRules().keys()].sort()).toEqual([...hanabiraReview().examples.keys()].sort());
  });

  describe("for Verb 出す (N4:69)", () => {
    const token = (surface: string, lemma: string, kind: string, conjugationForm: string | null = null) => ({ surface, reading: surface, lemma, partOfSpeech: ["動詞", kind], conjugationForm, start: 0, end: surface.length });
    const matches = (...tokens: ReturnType<typeof token>[]) => matchRule(hanabiraRules().get("N4:69")!, tokens).length > 0;
    const out = token("出し", "出す", "非自立可能", "連用形-一般");

    it("finds a verb stem with 出す, and 歌い出す, which Sudachi reads as one word", () => {
      expect(matches(token("降り", "降る", "一般", "連用形-一般"), out)).toBe(true);
      expect(matches(token("歌い出し", "歌い出す", "一般", "連用形-一般"))).toBe(true);
    });

    it("does not find 出す on its own, or in a word such as 思い出す", () => {
      expect(matches(out)).toBe(false);
      expect(matches(token("思い出し", "思い出す", "一般", "連用形-一般"))).toBe(false);
    });
  });
});
