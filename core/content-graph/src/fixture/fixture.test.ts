import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { emptyGraph } from "../graph.ts";
import { createAuthoring, loadN5Fixture } from "../authoring/index.ts";
import { createFakeAuthoring, createFakeContentGraph, migrateContentGraph, n5Fixture } from "../testing.ts";
import { createContentGraph } from "../index.ts";

const { graph, ids } = n5Fixture();
const approved = <T extends { approval: string; retired: boolean }>(rows: T[]) => rows.filter((r) => r.approval === "approved" && !r.retired);

describe("the N5 fixture graph", () => {
  it("holds ten N5 Grammar Points and ten N5 Words with their Sentences, and nothing else", () => {
    expect(graph.studyItem.filter((s) => s.type === "grammar_point")).toHaveLength(10);
    expect(graph.studyItem).toHaveLength(10);
    expect(graph.word).toHaveLength(10);
    expect(new Set(graph.levelCandidate.map((l) => l.level))).toEqual(new Set(["N5"]));
    const filled = Object.entries(graph).filter(([, rows]) => rows.length).map(([name]) => name).sort();
    expect(filled).toEqual([
      "example", "exampleAnswer", "grammarPoint", "japaneseExplanation", "levelCandidate", "provenance",
      "sentence", "sentenceDemonstratesGrammar", "sentenceUsesWord", "studyItem", "word", "wordForm", "wordReading", "wordSense",
    ]);
  });

  it("serves its Words as dictionary data, by their Kanji form", async () => {
    expect(await createFakeContentGraph(graph).word(ids.words["日本"]!)).toMatchObject({ level: "N5", forms: [{ text: "日本" }] });
  });

  it("writes every Word in Kanji, none of them usually-kana", () => {
    expect(graph.word.every((w) => !w.usuallyKana)).toBe(true);
  });

  it("gives each Word two Sentences that use it", () => {
    for (const id of Object.values(ids.words)) expect(graph.sentenceUsesWord.filter((u) => u.wordId === id)).toHaveLength(2);
  });

  it("numbers its ids from 1, after the Provenance's 0", () => {
    expect(graph.provenance[0]!.id).toBe("00000058-0000-7000-8000-000000000000");
    expect(graph.word[0]!.id).toBe("00000058-0000-7000-8000-000000000001");
  });

  it("starts every Word's form, reading and sense at position 0, and every Sentence with no unlevelled Words", () => {
    expect(new Set([...graph.wordForm, ...graph.wordReading, ...graph.wordSense].map((row) => row.position))).toEqual(new Set([0]));
    expect(new Set(graph.sentence.map((s) => s.unlevelledWordCount))).toEqual(new Set([0]));
  });

  it("is ibbun-owned content with fixture Provenance", () => {
    expect(graph.provenance).toEqual([expect.objectContaining({ source: { kind: "fixture" }, licence: "ibbun" })]);
  });

  it("gives every Grammar Point two approved Examples that meet the approval rule", () => {
    const explained = new Set(approved(graph.japaneseExplanation).map((e) => e.grammarPointId));
    for (const item of graph.studyItem) {
      const examples = approved(graph.example).filter((e) => e.studyItemId === item.id);
      expect(examples.length, item.id).toBeGreaterThanOrEqual(2);
      for (const e of examples) {
        const sentence = graph.sentence.find((s) => s.id === e.sentenceId)!;
        expect(sentence.translationEn).toBeTruthy();
        const answer = graph.exampleAnswer.find((a) => a.exampleId === e.id && a.kind === "accepted")!;
        expect(sentence.text.slice(e.spanStart, e.spanEnd)).toBe(answer.written);
        expect(answer.reading).toMatch(/^[ぁ-ゖー]+$/);
        expect(explained.has(item.id), item.id).toBe(true);
      }
    }
  });

});

describe("loadN5Fixture", () => {
  it("refuses in production", async () => {
    const target = emptyGraph();
    await expect(loadN5Fixture(createFakeAuthoring(target), { NODE_ENV: "production" })).rejects.toThrow(/production/);
    expect(target.studyItem).toHaveLength(0);
  });

  it("loads into the in-memory fake once, and the read interface serves it", async () => {
    const target = emptyGraph();
    const authoring = createFakeAuthoring(target);
    expect(await loadN5Fixture(authoring, { NODE_ENV: "test" })).toBe("N5 fixture: 10 Grammar Points and 10 Words loaded");
    expect(await loadN5Fixture(authoring, {})).toMatch(/already/);
    expect(target.studyItem).toHaveLength(10);
    const page = await createFakeContentGraph(target).studyItem(ids.grammar["〜です"]!);
    expect(page?.examples).toHaveLength(2);
    expect(await createFakeContentGraph(target).levelList("N5", "grammar_point")).toHaveLength(10);
  });
});

describe("loadN5Fixture over Postgres", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
    await migrateContentGraph(db);
  }, 120_000);
  afterAll(async () => {
    await db?.$client.end();
    await pg?.stop();
  });

  it("loads the same graph the fake holds", async () => {
    await loadN5Fixture(createAuthoring(db), { NODE_ENV: "development" });
    const reads = createContentGraph(db);
    expect(await reads.levelList("N5", "grammar_point")).toEqual(await createFakeContentGraph(graph).levelList("N5", "grammar_point"));
    expect(await reads.word(ids.words["水"]!)).toEqual(await createFakeContentGraph(graph).word(ids.words["水"]!));
  });
});
