import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SAMPLE_STORIES } from "@ibbun/content-graph";
import { createFakeAuthoring, createFakeContentGraph, emptyGraph } from "@ibbun/content-graph/testing";
import { applySampleStories } from "./index.ts";
import { sampleStories } from "./stories.ts";

const TEXTS = [
  "朝、ドアの前に手紙がありました。「今日、公園に来てください。」名前はありません。だれの手紙ですか。わたしは公園に行きました。公園にはだれもいません。でも、木の下に小さいねこがいました。ねこの前に、もう一つ手紙がありました。「わたしの名前はハナです。友だちになりましょう。」わたしはねこを見ました。ねこもわたしを見ました。それから、毎日、ハナといっしょに公園で昼ご飯を食べます。",
  "夕方、駅の前で雨がふっています。わたしはかさを持っていません。知らないおばあさんが来ました。「このかさを使ってください。」「わたしの家はすぐそこです。」つぎの日、わたしはかさを返しに行きました。でも、そこに家はありません。古い木が一本あります。木の下に小さい紙がありました。「かさは、つぎの人にあげてください。」今日も雨です。駅の前に、かさのない男の子がいます。わたしは言いました。「このかさを使ってください。」",
];

const world = ({ without }: { without?: string } = {}) => {
  const graph = emptyGraph();
  const provenanceId = randomUUID();
  const life = { approval: "approved", retired: false, provenanceId } as const;
  graph.provenance.push({ id: provenanceId, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const sentences = sampleStories().flatMap((story) => story.sentences);
  for (const key of new Set(sentences.flatMap((s) => s.tokens.flatMap((t) => (t.jmdict ? [t.jmdict] : []))))) {
    if (key === without) continue;
    const id = randomUUID();
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...life });
    graph.wordForm.push({ id: randomUUID(), wordId: id, position: 0, text: key, ...life });
    graph.sourceKey.push({ dataset: "jmdict", upstreamKey: key, recordId: id });
  }
  for (const key of new Set(sentences.flatMap((s) => s.grammar.map((g) => g.hanabira)))) {
    const id = randomUUID();
    graph.studyItem.push({ id, type: "grammar_point", ...life });
    graph.grammarPoint.push({ studyItemId: id, title: key, forms: [], formation: [], register: "neutral", meaning: key, notes: null, matcherRule: null });
    graph.sourceKey.push({ dataset: "hanabira", upstreamKey: key, recordId: id });
  }
  const authoring = createFakeAuthoring(graph);
  return { graph, load: () => applySampleStories((work) => work(authoring)), passages: () => Promise.all(SAMPLE_STORIES.passageIds.map((id) => createFakeContentGraph(graph).readingPassage(id))) };
};

describe("applySampleStories", () => {
  it("publishes the two approved texts under the ids the reading list asks for", async () => {
    const w = world();
    expect(await w.load()).toEqual({ added: 2, missing: [] });
    const passages = await w.passages();
    expect(passages.map((p) => p?.title)).toEqual(["ねこの手紙", "雨の日のかさ"]);
    expect(passages.map((p) => p?.sentences.map((s) => s.text).join(""))).toEqual(TEXTS);
    expect(w.graph.sentence.every((s) => s.unlevelledWordCount === 0)).toBe(true);
  });

  it("links each Word and Grammar Point to the place in the text that uses it", async () => {
    const w = world();
    await w.load();
    const keyOf = new Map(w.graph.sourceKey.map((k) => [k.recordId, k.upstreamKey]));
    const [cat] = await w.passages();
    const first = cat!.sentences[0]!;
    expect(first.words.map((u) => [keyOf.get(u.wordId), first.text.slice(u.start, u.end)])).toEqual([["1428280", "朝"], ["1087820", "ドア"], ["1392580", "前"], ["1327720", "手紙"], ["1296400", "あり"]]);
    expect(first.grammarPoints.map((g) => [keyOf.get(g.grammarPointId), first.text.slice(g.start, g.end)])).toEqual([["N5:38", "の前に"], ["N5:63", "がありました"]]);
  });

  it("changes nothing the second time, even after the supervisor retired one", async () => {
    const w = world();
    await w.load();
    w.graph.readingPassage[0]!.retired = true;
    const before = structuredClone(w.graph);
    expect(await w.load()).toEqual({ added: 0, missing: [] });
    expect(w.graph).toEqual(before);
  });

  it("publishes nothing and names what is missing when a Word is not in the graph", async () => {
    const w = world({ without: "1467640" });
    const before = structuredClone(w.graph);
    expect(await w.load()).toEqual({ added: 0, missing: ["jmdict 1467640"] });
    expect(w.graph).toEqual(before);
  });
});
