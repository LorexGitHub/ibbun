import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { StudyItemId } from "@ibbun/shared";
import { createDb, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { createContentGraph, type ContentGraph } from "./index.ts";
import { createFakeContentGraph, migrateContentGraph, seedContentGraph, type Graph } from "./testing.ts";
import { fixture } from "./tests/fixture.ts";

const g = fixture();
const id = (key: keyof typeof g.ids) => g.ids[key] as StudyItemId;

const contract = (make: () => Promise<ContentGraph>) => {
  let cg: ContentGraph;
  beforeAll(async () => {
    cg = await make();
  });

  describe("successorOf", () => {
    it("names the visible Word that supersedes a Retired Word", async () => {
      expect(await cg.successorOf(id("retiredWord"))).toBe(id("taberu"));
    });

    it.each(["taberu", "draftWord", "missing"] as const)("names no successor for %s", async (key) => {
      expect(await cg.successorOf(id(key))).toBeNull();
    });
  });

  describe("readingPassage", () => {
    it("returns the approved Sentences in order, each with the Words it uses", async () => {
      const passage = await cg.readingPassage(g.ids.passage);
      expect(passage).toMatchObject({ id: g.ids.passage, title: "朝ごはん", form: "prose" });
      expect(passage?.sentences.map((s) => s.id)).toEqual([g.ids.sentence]);
      expect(passage?.sentences[0]?.words).toEqual([{ wordId: id("taberu"), start: 3, end: 6 }]);
      expect(passage?.attribution).toBeDefined();
    });

    it.each(["draftPassage", "missing"] as const)("returns nothing for %s", async (key) => {
      expect(await cg.readingPassage(g.ids[key])).toBeNull();
    });
  });

  describe("studyItem", () => {
    it("returns a Grammar Point with its Japanese Explanation and related points, overrides applied", async () => {
      const page = await cg.studyItem(id("teshimau"));
      expect(page?.item).toMatchObject({
        type: "grammar_point",
        title: "〜てしまう",
        meaning: "to do completely; to do by mistake",
        japaneseExplanation: "動作が完了したことや、残念な気持ちを表す。",
        level: "N3",
      });
      expect(page?.links).toEqual([
        {
          kind: "relates_to",
          relation: "contrast",
          comparison: "ちゃう is the casual contraction.",
          grammarPoint: { id: id("chau"), type: "grammar_point", level: null, label: "〜ちゃう", reading: null, meaning: "casual てしまう" },
        },
      ]);
    });

    it("returns the Examples with their Sentence and approved answer data, nothing unapproved", async () => {
      const page = await cg.studyItem(id("teshimau"));
      expect(page?.examples).toEqual([
        {
          id: g.ids.example,
          sentence: {
            id: g.ids.sentence,
            text: "パンを食べる。",
            translationEn: "I eat bread.",
            tokens: g.tokens,
            attribution: [],
          },
          target: { start: 3, end: 6 },
          targetSenseId: null,
          hint: "eat",
          comprehensionQuestion: null,
          accepted: [{ id: g.ids.accepted, written: "食べる", reading: "たべる" }],
          alternates: [{ id: g.ids.alternate, written: "食う", message: "That works, but we want the neutral verb." }],
          knownWrong: [{ id: g.ids.knownWrong, written: "飲む", message: "飲む is to drink." }],
          attribution: [],
        },
      ]);
    });

    it.each(["taberu", "draftWord", "missing"] as const)("returns nothing for %s, which is no visible Grammar Point", async (key) => {
      expect(await cg.studyItem(id(key))).toBeNull();
    });

    it("leaves out Examples whose Sentence is not approved", async () => {
      expect((await cg.studyItem(id("chau")))?.examples).toEqual([]);
    });

    it("takes the newest of two Level Candidates of the same kind", async () => {
      expect((await cg.studyItem(id("teshimau")))?.item.level).toBe("N3");
    });
  });

  describe("word", () => {
    it("returns a Word as dictionary data: visible forms, readings and senses in order, overrides applied, and its level", async () => {
      expect(await cg.word(id("taberu"))).toEqual({
        id: id("taberu"),
        level: "N5",
        usuallyKana: false,
        forms: [
          { id: g.ids.taberuForm, text: "食べる" },
          { id: g.ids.taberuSecondForm, text: "喰べる" },
        ],
        readings: [{ id: g.ids.taberuReading, text: "たべる" }],
        senses: [{ id: g.ids.taberuSense, partsOfSpeech: ["v1"], glosses: ["to eat", "to consume"] }],
      });
    });

    it("ranks Level Candidates Editorial over List over Derived, ignoring unapproved and retired ones", async () => {
      expect((await cg.word(id("taberu")))?.level).toBe("N5");
      expect((await cg.word(id("nomu")))?.level).toBe("N4");
    });

    it.each(["draftWord", "rejectedWord", "retiredWord", "missing", "teshimau"] as const)("returns nothing for %s", async (key) => {
      expect(await cg.word(id(key))).toBeNull();
    });
  });

  describe("levelList", () => {
    it("lists the visible Grammar Points whose current level is that level", async () => {
      expect((await cg.levelList("N3", "grammar_point")).map((s) => s.label)).toEqual(["〜てしまう"]);
      expect(await cg.levelList("N4", "grammar_point")).toEqual([]);
    });
  });

  describe("atLevel", () => {
    it("keeps the Grammar Points whose current level is that level, in the order given", async () => {
      expect(await cg.atLevel([id("chau"), id("missing"), id("teshimau"), id("taberu")], "N3")).toEqual([id("teshimau")]);
      expect(await cg.atLevel([id("teshimau")], "N4")).toEqual([]);
      expect(await cg.atLevel([], "N5")).toEqual([]);
    });
  });

  describe("rejected input", () => {
    const bad = (name: string, call: () => Promise<unknown>) => it(name, async () => void (await expect(call()).rejects.toThrow(/invalid/)));
    bad("studyItem: an id that is not a uuid", () => cg.studyItem("x" as never));
    bad("readingPassage: an id that is not a uuid", () => cg.readingPassage("x"));
    bad("word: an id that is not a uuid", () => cg.word("x" as never));
    bad("successorOf: an id that is not a uuid", () => cg.successorOf("x" as never));
    bad("levelList: a level outside N5 to N1", () => cg.levelList("N6" as never, "grammar_point"));
    bad("levelList: a type that cannot be browsed", () => cg.levelList("N5", "listening_clip" as never));
    bad("atLevel: an id that is not a uuid", () => cg.atLevel(["x" as never], "N5"));
    bad("atLevel: a level outside N5 to N1", () => cg.atLevel([], "N0" as never));
    bad("search: a blank query", () => cg.search("  "));
    bad("search: an empty query", () => cg.search(""));
    bad("search: an oversized query", () => cg.search("a".repeat(201)));
    bad("search: a zero limit", () => cg.search("to", { limit: 0 }));
    bad("search: a fractional limit", () => cg.search("to", { limit: 1.5 }));
    bad("search: a limit over the bound", () => cg.search("to", { limit: 201 }));
    bad("search: an unknown option", () => cg.search("to", { x: 1 } as never));
    bad("search: a type that cannot be browsed", () => cg.search("to", { type: "listening_clip" as never }));
  });

  describe("search", () => {
    const labels = async (q: string, limit?: number) => (await cg.search(q, limit === undefined ? undefined : { limit })).map((s) => s.label);

    it("finds Grammar Points by title and meaning, and never a Word", async () => {
      expect(await labels("〜てしま")).toEqual(["〜てしまう"]);
      expect(await labels("CASUAL")).toEqual(["〜ちゃう"]);
      expect(await labels("食べる")).toEqual([]);
    });

    it("finds a Grammar Point by any of its forms, not only its title", async () => {
      expect(await labels("ちまいます")).toEqual(["〜てしまう"]);
    });

    it("searches one type when asked", async () => {
      expect((await cg.search("to", { type: "grammar_point" })).map((s) => s.label)).toEqual(["〜てしまう"]);
      expect((await cg.search("food", { type: "grammar_point" }))).toEqual([]);
    });

    it("ranks exact matches first, then the Grammar Points on a level", async () => {
      expect(await labels("〜ちゃう")).toEqual(["〜ちゃう"]);
      expect(await labels("てしまう")).toEqual(["〜てしまう", "〜ちゃう"]);
    });

    it("reads a romaji query as kana too", async () => {
      expect(await labels("chimaimasu")).toEqual(["〜てしまう"]);
    });

    it("matches the overridden text, not the text it replaced", async () => {
      expect(await labels("to do completely; to do by mistake")).toEqual(["〜てしまう"]);
      expect(await labels("by mistake")).toEqual(["〜てしまう"]);
    });

    it("honours the limit", async () => {
      expect(await labels("てしまう", 1)).toHaveLength(1);
    });
  });
};

const reversed = (graph: Graph): Graph =>
  Object.fromEntries(Object.entries(graph).map(([table, rows]) => [table, [...rows].reverse()])) as Graph;

describe.each([
  ["in ID order", g.graph],
  ["newest first", reversed(g.graph)],
])("rows stored %s", (_, graph) => {
  describe("fake content graph", () => {
    contract(async () => createFakeContentGraph(graph));
  });

  describe("content graph, against Postgres", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
    await migrateContentGraph(db);
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });

  contract(async () => {
    await seedContentGraph(db, graph);
    return createContentGraph(db);
  });

  it("reads a list of ids longer than one query can name", async () => {
    const absent = Array.from({ length: 130_000 }, (_, i) => `10000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}` as StudyItemId);
    expect(await createContentGraph(db).atLevel([...absent, id("teshimau")], "N3")).toEqual([id("teshimau")]);
  }, 60_000);
  });
});
