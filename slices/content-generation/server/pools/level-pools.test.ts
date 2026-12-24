import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { createFakeNlp, type Token } from "@ibbun/nlp";
import type { Llm } from "@ibbun/llm";
import { storedTokens, writeLevelPools } from "./level-pools.ts";

const token = (surface: string, partOfSpeech = "名詞"): Token => ({ surface, lemma: surface, reading: surface, partOfSpeech: [partOfSpeech], conjugation: null });
const nlp = createFakeNlp([token("猫"), token("犬"), token("鳥"), token("龍"), token("橋"), token("箱"), token("だけ", "助詞"), token("。", "補助記号")]);
const uuid = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const ok = { approval: "approved" as const, retired: false };

const graphWith = (points: { key: string; level?: string; examples?: number; approval?: "draft"; unkeyed?: boolean }[]) => {
  const graph = emptyGraph();
  const push = (table: keyof typeof graph, row: object) => (graph[table] as object[]).push(row);
  points.forEach(({ key, level = "N5", examples = 1, approval, unkeyed }, i) => {
    const id = uuid(i);
    push("studyItem", { id, type: "grammar_point", ...ok, ...(approval ? { approval } : {}) });
    push("grammarPoint", { studyItemId: id, title: key, formation: ["N + だけ"], meaning: "only", notes: null, matcherRule: { pattern: [{ lemma: "だけ" }] } });
    push("levelCandidate", { id: uuid(100 + i), studyItemId: id, level, kind: "list", ...ok });
    if (!unkeyed) push("sourceKey", { dataset: "hanabira", upstreamKey: key, recordId: id });
    for (let e = 0; e < examples; e += 1) {
      push("sentence", { id: uuid(200 + i), text: "鳥だけ。", ...ok });
      push("example", { id: uuid(300 + i), studyItemId: id, sentenceId: uuid(200 + i), ...ok });
    }
  });
  for (const [i, [word, level]] of [["猫", "N5"], ["犬", "N5"], ["鳥", "N5"], ["龍", "N1"]].entries()) {
    push("wordForm", { id: uuid(400 + i), wordId: uuid(500 + i), text: word, ...ok });
    push("levelCandidate", { id: uuid(600 + i), studyItemId: uuid(500 + i), level, kind: "list", ...ok });
  }
  // why: 橋 has a harder homograph listed first, and 箱 is in the dictionary with no level
  for (const [n, text, level] of [[1, "橋", "N1"], [2, "橋", "N5"], [3, "箱", null]] as const) {
    push("wordForm", { id: uuid(700 + n), wordId: uuid(800 + n), text, ...ok });
    if (level) push("levelCandidate", { id: uuid(900 + n), studyItemId: uuid(800 + n), level, kind: "list", ...ok });
  }
  return createFakeAuthoring(graph);
};

const writer = (...examples: string[]) => {
  let asked = 0;
  const usage = { inputTokens: 1, outputTokens: 1 };
  const llm = {
    generate: async () => {
      asked += 1;
      return { output: { form: "N + だけ", situation: "someone limits", situationTags: ["daily-actions"], examples }, model: "m", usage, costUsd: 1 };
    },
    review: async () => ({ output: { problems: [] }, model: "r", usage, costUsd: 0 }),
  } as unknown as Llm;
  return { llm, asked: () => asked };
};

describe("writeLevelPools", () => {
  it("writes a pool under the source key of each approved point of the level that has an Example", async () => {
    const a = graphWith([{ key: "N5:1" }, { key: "N4:1", level: "N4" }, { key: "N5:2", examples: 0 }]);
    const { llm } = writer("猫だけ。", "犬だけ。", "猫だけ");
    const result = await writeLevelPools({ a, nlp, llm }, "N5", {});
    expect(Object.keys(result.pools)).toEqual(["hanabira:N5:1"]);
    expect(result).toMatchObject({ studyable: 1, refused: [], costUsd: 1 });
  });

  it("refuses an example without the Grammar Point or with a word above the level", async () => {
    const { llm } = writer("猫。", "龍だけ。", "犬だけ。");
    const result = await writeLevelPools({ a: graphWith([{ key: "N5:1" }]), nlp, llm }, "N5", {});
    expect(result.pools).toEqual({});
    expect(result.refused[0]).toContain("猫。: does not use the Grammar Point");
    expect(result.refused[0]).toContain("「龍」 is N1");
    expect(result.refused[0]).not.toContain("犬だけ。:");
  });

  it("keeps the pools already written, asks only for the rest, and never reuses their examples", async () => {
    const written = { "hanabira:N5:1": { form: "f", situation: "s", situationTags: ["rules" as const], examples: ["猫だけ。", "犬だけ。", "鳥だけ"] } };
    const { llm, asked } = writer("猫だけ。", "犬だけ。", "鳥だけ");
    const result = await writeLevelPools({ a: graphWith([{ key: "N5:1" }, { key: "N5:2" }]), nlp, llm }, "N5", written);
    expect(result.pools).toEqual(written);
    expect(result.refused[0]).toContain("another Grammar Point already uses it");
    expect(asked()).toBe(3);
  });

  it("skips a point that is not approved or has no source key", async () => {
    const a = graphWith([{ key: "N5:1", approval: "draft" }, { key: "N5:2", unkeyed: true }]);
    const { llm, asked } = writer("猫だけ。", "犬だけ。", "鳥だけ");
    expect(await writeLevelPools({ a, nlp, llm }, "N5", {})).toMatchObject({ studyable: 0, pools: {} });
    expect(asked()).toBe(0);
  });

  it("orders the pools by the number in the source key", async () => {
    const written = Object.fromEntries(["N5:2", "N5:10"].map((key) => [`hanabira:${key}`, { form: "f", situation: "s", situationTags: ["rules" as const], examples: [`${key}一`, `${key}二`, `${key}三`] }]));
    const result = await writeLevelPools({ a: graphWith([{ key: "N5:10" }, { key: "N5:2" }]), nlp, llm: writer().llm }, "N5", written);
    expect(Object.keys(result.pools)).toEqual(["hanabira:N5:2", "hanabira:N5:10"]);
  });

  it("judges a word by its easiest homograph, and refuses one that has no level", async () => {
    const { llm } = writer("橋だけ。", "箱だけ。", "猫だけ。");
    const result = await writeLevelPools({ a: graphWith([{ key: "N5:1" }]), nlp, llm }, "N5", {});
    expect(result.refused[0]).toContain("箱だけ。: 「箱」 is Unlevelled");
    expect(result.refused[0]).not.toContain("橋だけ。:");
  });

  it("places each token after the one before it", async () => {
    expect((await storedTokens(nlp, "猫だけ。")).map(({ start, end }) => [start, end])).toEqual([[0, 1], [1, 3], [3, 4]]);
  });

  it("reports a point whose writer fails, and goes on", async () => {
    const llm = { generate: async () => Promise.reject(new Error("boom")) } as unknown as Llm;
    const result = await writeLevelPools({ a: graphWith([{ key: "N5:1" }]), nlp, llm }, "N5", {});
    expect(result.refused).toEqual(["hanabira:N5:1 N5:1: Error: boom"]);
  });
});
