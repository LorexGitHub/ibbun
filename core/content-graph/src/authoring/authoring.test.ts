import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@ibbun/db";
import { transaction } from "@ibbun/db/transaction";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { emptyGraph, type Graph } from "../graph.ts";
import type { Approval, Token } from "../schema.ts";
import { createFakeAuthoring, migrateContentGraph, seedContentGraph } from "../testing.ts";
import { createAuthoring, MAX_ATTEMPTS, StaleVersionError, type Authoring, type Clock, type MatcherRule } from "./index.ts";
import { memoryStore, postgresStore, type Store } from "./store.ts";

import type { Decision } from "./index.ts";

const decideNow = async (a: Authoring, decision: Omit<Decision, "expectedVersion">) => a.decide({ ...decision, expectedVersion: await a.version(decision.recordId) });

const w0 = randomUUID();
const supervisor = { kind: "supervisor" } as const;
const reviewer = { kind: "reviewer", model: "opus", rubricVersion: "r1" } as const;

const tickingClock = (): Clock => {
  let t = Date.parse("2026-11-06T00:00:00Z");
  return { now: () => new Date((t += 1000)), newId: randomUUID };
};

const world = (...examples: Approval[]) => {
  const graph = emptyGraph();
  const provenanceId = randomUUID();
  const life = (approval: Approval = "approved") => ({ approval, retired: false, provenanceId });
  graph.provenance.push({ id: provenanceId, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const item = randomUUID();
  graph.studyItem.push({ id: item, type: "grammar_point", ...life() });
  graph.grammarPoint.push({ studyItemId: item, title: "〜る", forms: [], formation: [], register: "neutral", meaning: "", notes: null, matcherRule: null });
  graph.japaneseExplanation.push({ id: randomUUID(), wordSenseId: null, grammarPointId: item, text: "説明。", ...life() });
  const word = randomUUID();
  graph.word.push({ id: word, priorityTags: [], usuallyKana: false, ...life() });
  const sentence = randomUUID();
  graph.sentence.push({ id: sentence, text: "パンを食べる。", translationEn: null, tokens: [], unlevelledWordCount: 0, ...life() });
  const exampleIds = examples.map((approval) => {
    const id = randomUUID();
    graph.example.push({ id, sentenceId: sentence, studyItemId: item, spanStart: 3, spanEnd: 6, targetSenseId: null, hint: null, comprehensionQuestion: null, ...life(approval) });
    return id;
  });
  const importRun = randomUUID();
  graph.importRun.push({ id: importRun, dataset: "jmdict", upstreamVersion: "1", checksum: "x", status: "applied", counts: {}, appliedAt: null });
  return { graph, item, word, sentence, examples: exampleIds, importRun };
};

const TABETEIRU: Token[] = [
  { surface: "食べ", reading: "たべ", lemma: "食べる", partOfSpeech: ["動詞", "一般"], conjugationForm: "連用形-一般", start: 0, end: 2 },
  { surface: "て", reading: "て", lemma: "て", partOfSpeech: ["助詞", "接続助詞"], conjugationForm: null, start: 2, end: 3 },
  { surface: "いる", reading: "いる", lemma: "いる", partOfSpeech: ["動詞", "非自立可能"], conjugationForm: "終止形-一般", start: 3, end: 5 },
  { surface: "。", reading: "。", lemma: "。", partOfSpeech: ["補助記号", "句点"], conjugationForm: null, start: 5, end: 6 },
];
const TE_IRU: MatcherRule = { pattern: [{ lemma: "て" }, { lemma: "いる" }] };

const grammarWorld = ({ examples = [], explanations = [] }: { examples?: Approval[]; explanations?: Approval[] }) => {
  const graph = emptyGraph();
  const provenanceId = randomUUID();
  const life = (approval: Approval = "approved") => ({ approval, retired: false, provenanceId });
  graph.provenance.push({ id: provenanceId, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const item = randomUUID();
  graph.studyItem.push({ id: item, type: "grammar_point", ...life("draft") });
  graph.grammarPoint.push({ studyItemId: item, title: "〜ている", forms: [{ text: "ている", register: "casual" }], formation: ["V-て", "いる"], register: "neutral", meaning: "is doing", notes: null, matcherRule: TE_IRU });
  const sentence = (text: string, tokens: Token[] = TABETEIRU) => {
    const id = randomUUID();
    graph.sentence.push({ id, text, translationEn: null, tokens, unlevelledWordCount: 0, ...life() });
    return id;
  };
  const exampleIds = examples.map((approval) => {
    const id = randomUUID();
    graph.example.push({ id, sentenceId: sentence("食べている。"), studyItemId: item, spanStart: 2, spanEnd: 5, targetSenseId: null, hint: null, comprehensionQuestion: null, ...life(approval) });
    return id;
  });
  const explanationIds = explanations.map((approval) => {
    const id = randomUUID();
    graph.japaneseExplanation.push({ id, wordSenseId: null, grammarPointId: item, text: "しているところ。", ...life(approval) });
    return id;
  });
  const demonstrates = (text: string, tokens: Token[], approval: Approval = "approved") =>
    graph.sentenceDemonstratesGrammar.push({ id: randomUUID(), sentenceId: sentence(text, tokens), grammarPointId: item, spanStart: 0, spanEnd: text.length, ...life(approval) });
  return { graph, item, examples: exampleIds, explanations: explanationIds, demonstrates };
};

type Harness = { authoring: Authoring; seed: (graph: Graph) => Promise<void> };

const contract = (make: () => Promise<Harness>) => {
  let h: Harness;
  beforeAll(async () => {
    h = await make();
  });
  const given = async (...examples: Approval[]) => {
    const w = world(...examples);
    await h.seed(w.graph);
    return { ...w, a: h.authoring };
  };
  const givenPoint = async (spec: Parameters<typeof grammarWorld>[0], build: (w: ReturnType<typeof grammarWorld>) => void = () => {}) => {
    const w = grammarWorld(spec);
    build(w);
    await h.seed(w.graph);
    return { ...w, a: h.authoring };
  };

  describe("writes and reads that include drafts", () => {
    it("reads draft and approved rows alike, and writes updates", async () => {
      const { a, item, examples } = await given("approved", "draft");
      expect((await a.rows("example", { studyItemId: item })).map((e) => e.id).sort()).toEqual([...examples].sort());
      await a.update("example", { id: examples[1]! }, { hint: "eat" }, await a.version(examples[1]!));
      expect((await a.rows("example", { id: examples[1]! }))[0]).toMatchObject({ hint: "eat", approval: "draft" });
    });

    it("picks only the named columns of matching rows", async () => {
      const { a, sentence } = await given();
      const [row] = await a.rows("sentence", { id: sentence });
      expect(await a.pick("sentence", ["id", "text"], { id: sentence })).toEqual([{ id: sentence, text: row!.text }]);
      await expect(a.pick("sentence", [], { id: sentence })).rejects.toThrow();    });

    it("inserts new records", async () => {
      const { a, sentence } = await given();
      const id = randomUUID();
      const [provenance] = await a.rows("sentence", { id: sentence });
      await a.insert("sentence", [{ ...provenance!, id, text: "水を飲む。", approval: "draft" }]);
      expect((await a.rows("sentence", { id }))[0]?.text).toBe("水を飲む。");
    });

    it("keeps the speaker of each dialogue line, and none on prose", async () => {
      const { a, sentence } = await given();
      const { provenanceId } = (await a.rows("sentence", { id: sentence }))[0]!;
      const life = { approval: "draft", retired: false, provenanceId } as const;
      const passageId = randomUUID();
      await a.insert("readingPassage", [{ id: passageId, title: "会話", form: "dialogue", comprehensionQuestions: [], ...life }]);
      await a.insert("passageContainsSentence", [
        { id: randomUUID(), passageId, sentenceId: sentence, position: 0, speaker: "男", ...life },
        { id: randomUUID(), passageId, sentenceId: sentence, position: 1, speaker: null, ...life },
      ]);
      const lines = (await a.rows("passageContainsSentence", { passageId })).sort((x, y) => x.position - y.position);
      expect(lines.map((l) => l.speaker)).toEqual(["男", null]);
    });
  });

  describe("derived links", () => {
    const link = (word: string, provenanceId: string) => ({ id: randomUUID(), retiredWordId: word, wordId: word, approval: "approved" as const, retired: false, provenanceId });

    it("hard-deletes derived links by id and leaves the rest", async () => {
      const w = world();
      const derived = randomUUID();
      w.graph.provenance.push({ id: derived, source: { kind: "derived", process: "p", version: "1" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
      const [gone, kept] = [link(w.word, derived), link(w.word, derived)];
      w.graph.wordSupersededBy.push(gone, kept);
      await h.seed(w.graph);
      await h.authoring.removeDerivedLinks("wordSupersededBy", [gone.id]);
      expect((await h.authoring.rows("wordSupersededBy", { provenanceId: derived })).map((r) => r.id)).toEqual([kept.id]);
    });

    it("refuses to delete a link that is not derived, and deletes nothing", async () => {
      const w = world();
      const derived = randomUUID();
      w.graph.provenance.push({ id: derived, source: { kind: "derived", process: "p", version: "1" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
      const [fine, authored] = [link(w.word, derived), link(w.word, w.graph.provenance[0]!.id)];
      w.graph.wordSupersededBy.push(fine, authored);
      await h.seed(w.graph);
      await expect(h.authoring.removeDerivedLinks("wordSupersededBy", [fine.id, authored.id])).rejects.toThrow(/not a derived link/);
      expect(await h.authoring.rows("wordSupersededBy", { id: fine.id })).toHaveLength(1);
    });

    it("refuses a table that holds no derived links", async () => {
      await expect(h.authoring.removeDerivedLinks("example" as never, [])).rejects.toThrow(/invalid link table/);
    });
  });

  describe("rejected input", () => {
    const rejects = (name: string, call: (a: Authoring, w: Awaited<ReturnType<typeof given>>) => Promise<unknown>) =>
      it(name, async () => {
        const w = await given("draft");
        await expect(call(w.a, w)).rejects.toThrow(/invalid/);
      });
    const base = (w: Awaited<ReturnType<typeof given>>) => ({ recordTable: "example" as const, recordId: w.examples[0]!, expectedVersion: 1, outcome: "approved" as const, decider: supervisor });

    rejects("rows: a table that does not exist", (a) => a.rows("nope" as never));
    rejects("rows: a filter column that does not exist", (a) => a.rows("example", { nope: 1 } as never));
    rejects("rows: an id filter that is not a uuid", (a) => a.rows("queueEntry", { id: "x" }));
    rejects("rows: a filter value of undefined", (a) => a.rows("example", { hint: undefined }));
    rejects("insert: a row with an unknown key", (a, w) => a.insert("sentence", [{ ...w.graph.sentence[0]!, id: randomUUID(), extra: 1 } as never]));
    rejects("insert: a row missing a column", (a, w) => a.insert("sentence", [{ id: randomUUID(), text: "x" } as never]));
    rejects("insert: a null in a required column", (a, w) => a.insert("sentence", [{ ...w.graph.sentence[0]!, id: randomUUID(), text: null } as never]));
    rejects("insert: an id that is not a uuid", (a, w) => a.insert("sentence", [{ ...w.graph.sentence[0]!, id: "x" }]));
    rejects("insert: an approval outside the enum", (a, w) => a.insert("sentence", [{ ...w.graph.sentence[0]!, id: randomUUID(), approval: "maybe" as never }]));
    rejects("update: an empty patch", (a, w) => a.update("example", { id: w.examples[0]! }, {}, 1));
    rejects("update: a patch with an unknown key", (a, w) => a.update("example", { id: w.examples[0]! }, { nope: 1 } as never, 1));
    rejects("update: a filter that is not a uuid", (a) => a.update("example", { id: "x" }, { hint: "h" }, 1));
    rejects("decide: an unknown key", (a, w) => a.decide({ ...base(w), extra: 1 } as never));
    rejects("decide: a record table without approval state", (a, w) => a.decide({ ...base(w), recordTable: "queueEntry" } as never));
    rejects("decide: a record id that is not a uuid", (a, w) => a.decide({ ...base(w), recordId: "x" }));
    rejects("decide: an empty reason", (a, w) => a.decide({ ...base(w), reason: "" }));
    rejects("decide: a whitespace-only reason", (a, w) => a.decide({ ...base(w), reason: "  " }));
    rejects("decide: a decider with an unknown key", (a, w) => a.decide({ ...base(w), decider: { kind: "supervisor", x: 1 } } as never));
    rejects("decide: a reviewer decider without a model", (a, w) => a.decide({ ...base(w), decider: { kind: "reviewer", rubricVersion: "r" } } as never));
    rejects("decisions: an id that is not a uuid", (a) => a.decisions("x"));
    rejects("approvalState: an id that is not a uuid", (a) => a.approvalState("x"));
    rejects("kanjiFacts: blank text", (a) => a.kanjiFacts("  "));
    rejects("kanjiFacts: oversized text", (a) => a.kanjiFacts("食".repeat(10_001)));
    rejects("isSuspended: an id that is not a uuid", (a) => a.isSuspended("x"));
    rejects("checkSuspension: an id that is not a uuid", (a) => a.checkSuspension("x"));
    rejects("checkMatcherRule: a rule with an unknown key", (a, w) => a.checkMatcherRule(w.item, { pattern: [{ lemma: "て" }], x: 1 } as never));
    rejects("checkMatcherRule: no alternatives in the list of them", (a, w) => a.checkMatcherRule(w.item, { pattern: [{ lemma: "て" }], or: [] }));
    rejects("checkMatcherRule: an alternative that constrains nothing", (a, w) => a.checkMatcherRule(w.item, { pattern: [{ lemma: "て" }], or: [[{}]] }));
    rejects("checkMatcherRule: an empty pattern", (a, w) => a.checkMatcherRule(w.item, { pattern: [] } as never));
    rejects("checkMatcherRule: a step that constrains nothing", (a, w) => a.checkMatcherRule(w.item, { pattern: [{}] }));
    rejects("checkMatcherRule: a grammar point id that is not a uuid", (a) => a.checkMatcherRule("x", { pattern: [{ lemma: "て" }] }));
    rejects("requestGeneration: a blank kind", (a, w) => a.requestGeneration({ targetId: w.item, kind: " ", reason: "r" }));
    rejects("requestGeneration: an unknown key", (a, w) => a.requestGeneration({ targetId: w.item, kind: "k", reason: "r", x: 1 } as never));
    rejects("requestGeneration: a target that is not a uuid", (a) => a.requestGeneration({ targetId: "x", kind: "k", reason: "r" }));
    rejects("setGenerationStatus: a status the caller may not set", (a, w) => a.setGenerationStatus(w.item, "failed" as never));
    rejects("setGenerationStatus: an id that is not a uuid", (a) => a.setGenerationStatus("x", "done"));
    rejects("claimGeneration: an id that is not a uuid", (a) => a.claimGeneration("x"));
    rejects("releaseGeneration: an id that is not a uuid", (a) => a.releaseGeneration("x"));
    rejects("failAttempt: an id that is not a uuid", (a) => a.failAttempt("x"));
    const run = { requestId: randomUUID(), model: "m", promptTemplateVersion: "1", inputs: [], tokens: 1, cost: 0.5 };
    rejects("recordGenerationRun: a negative cost", (a) => a.recordGenerationRun({ ...run, cost: -1 }));
    rejects("recordGenerationRun: a fractional token count", (a) => a.recordGenerationRun({ ...run, tokens: 1.5 }));
    rejects("recordGenerationRun: an unknown key", (a) => a.recordGenerationRun({ ...run, x: 1 } as never));
    rejects("enqueue: a reason outside the list", (a) => a.enqueue({ reason: "because" as never }));
    rejects("enqueue: an unknown key", (a) => a.enqueue({ reason: "suspended", x: 1 } as never));
    rejects("enqueue: a record id that is not a uuid", (a) => a.enqueue({ reason: "suspended", recordId: "x" }));
    rejects("queue: a filter with an unknown key", (a) => a.queue({ x: 1 } as never));
    rejects("queue: an import run id that is not a uuid", (a) => a.queue({ importRunId: "x" }));
    rejects("resolve: an id that is not a uuid", (a) => a.resolve("x"));
    rejects("removeDerivedLinks: an empty id list", (a) => a.removeDerivedLinks("sentenceUsesWord", []));
    rejects("removeDerivedLinks: a repeated id", (a) => a.removeDerivedLinks("sentenceUsesWord", [w0, w0]));
    rejects("removeDerivedLinks: an id that is not a uuid", (a) => a.removeDerivedLinks("sentenceUsesWord", ["x"]));
  });

  describe("Approval Decisions", () => {
    it("appends every decision and takes the latest as the record's state", async () => {
      const { a, examples } = await given("draft", "approved");
      const ex = examples[0]!;
      expect(await a.approvalState(ex)).toBeNull();
      await decideNow(a, { recordTable: "example", recordId: ex, outcome: "rejected", decider: reviewer, reason: "unnatural", verdicts: [{ criterion: "natural", pass: false }] });
      await decideNow(a, { recordTable: "example", recordId: ex, outcome: "approved", decider: supervisor });
      expect((await a.decisions(ex)).map((d) => d.outcome)).toEqual(["rejected", "approved"]);
      expect((await a.decisions(ex))[0]).toMatchObject({ reason: "unnatural", decider: reviewer, verdicts: [{ criterion: "natural", pass: false }] });
      expect(await a.approvalState(ex)).toBe("approved");
      expect((await a.rows("example", { id: ex }))[0]?.approval).toBe("approved");
    });

    it("keeps an escalated record a draft and queues it as escalated", async () => {
      const { a, examples } = await given("draft");
      await decideNow(a, { recordTable: "example", recordId: examples[0]!, outcome: "escalated", decider: reviewer });
      expect((await a.rows("example", { id: examples[0]! }))[0]?.approval).toBe("draft");
      expect((await a.queue({ reason: "escalated" })).map((e) => e.recordId)).toContain(examples[0]);
    });

    it("retires a record without changing its approval", async () => {
      const { a, sentence } = await given();
      await decideNow(a, { recordTable: "sentence", recordId: sentence, outcome: "retired", decider: supervisor });
      expect((await a.rows("sentence", { id: sentence }))[0]).toMatchObject({ approval: "approved", retired: true });
      expect(await a.approvalState(sentence)).toBe("retired");
    });
  });

  describe("saves based on an old version", () => {
    const approve = (recordId: string, expectedVersion: number) => ({ recordTable: "example" as const, recordId, expectedVersion, outcome: "approved" as const, decider: supervisor });

    it("refuses an Approval Decision and writes nothing", async () => {
      const { a, examples } = await given("draft");
      const id = examples[0]!;
      const seen = await a.version(id);
      await a.update("example", { id }, { hint: "changed elsewhere" }, seen);
      await expect(a.decide(approve(id, seen))).rejects.toThrow(/changed since it was loaded.*Reload/);
      expect((await a.rows("example", { id }))[0]?.approval).toBe("draft");
      expect(await a.decisions(id)).toEqual([]);
    });

    it("refuses a save after an Approval Decision and keeps the record", async () => {
      const { a, examples } = await given("draft");
      const id = examples[0]!;
      const seen = await a.version(id);
      await a.decide(approve(id, seen));
      await expect(a.update("example", { id }, { hint: "late" }, seen)).rejects.toThrow(StaleVersionError);
      expect((await a.rows("example", { id }))[0]?.hint).toBeNull();
    });

    it("refuses a save from a version that was already saved over once before", async () => {
      const { a, examples } = await given("draft");
      const id = examples[0]!;
      await a.update("example", { id }, { hint: "one" }, 1);
      await a.update("example", { id }, { hint: "two" }, 2);
      await expect(a.update("example", { id }, { hint: "late" }, 2)).rejects.toThrow(StaleVersionError);
      expect((await a.rows("example", { id }))[0]?.hint).toBe("two");
      expect(await a.version(id)).toBe(3);
    });

    it("refuses a save that names no version", async () => {
      const { a, examples } = await given("draft");
      await expect(a.update("example", { id: examples[0]! }, { hint: "h" })).rejects.toThrow(/invalid expected version/);
    });

    it("applies none of a unit when one record is old", async () => {
      const { a, examples } = await given("draft", "draft");
      const [first, second] = examples as [string, string];
      await a.update("example", { id: second }, { hint: "moved on" }, 1);
      await expect(a.decideUnit([approve(first, 1), approve(second, 1)])).rejects.toThrow(StaleVersionError);
      expect((await a.rows("example", { id: first }))[0]?.approval).toBe("draft");
      expect(await a.version(first)).toBe(1);
    });
  });

  describe("Suspended Study Items", () => {
    it("suspends a Study Item whose last approved Example is retired, once, with one Generation Request", async () => {
      const { a, item, examples } = await given("approved", "approved");
      await decideNow(a, { recordTable: "example", recordId: examples[0]!, outcome: "retired", decider: supervisor });
      expect(await a.isSuspended(item)).toBe(false);
      expect((await a.rows("generationRequest", { targetId: item })).map((r) => r.reason)).toEqual(["example retired"]);

      await decideNow(a, { recordTable: "example", recordId: examples[1]!, outcome: "retired", decider: supervisor });
      expect(await a.isSuspended(item)).toBe(true);
      expect(await a.rows("generationRequest", { targetId: item })).toHaveLength(1);
      expect((await a.queue({ reason: "suspended" })).filter((e) => e.recordId === item)).toHaveLength(1);
      expect(await a.checkSuspension(item)).toBe(true);
      expect((await a.queue({ reason: "suspended" })).filter((e) => e.recordId === item)).toHaveLength(1);
    });

    it("comes back once an Example is approved", async () => {
      const { a, item, examples } = await given("draft");
      expect(await a.checkSuspension(item)).toBe(true);
      expect((await a.rows("generationRequest", { targetId: item }))[0]).toMatchObject({ kind: "examples", reason: "suspended", status: "open" });
      await decideNow(a, { recordTable: "example", recordId: examples[0]!, outcome: "approved", decider: reviewer });
      expect(await a.isSuspended(item)).toBe(false);
      expect(await a.checkSuspension(item)).toBe(false);
    });

    it("lifts the suspension with an approved Example alone, whatever its Japanese Explanation", async () => {
      const { a, item, examples } = await givenPoint({ examples: ["draft"], explanations: ["rejected"] });
      expect(await a.isSuspended(item)).toBe(true);
      await decideNow(a, { recordTable: "example", recordId: examples[0]!, outcome: "approved", decider: reviewer });
      expect(await a.isSuspended(item)).toBe(false);
      expect(await a.checkSuspension(item)).toBe(false);
      expect((await a.queue({ reason: "suspended" })).filter((e) => e.recordId === item)).toEqual([]);
      const noExample = await givenPoint({ explanations: ["approved"] });
      expect(await a.isSuspended(noExample.item)).toBe(true);
    });

    it("does not suspend a Grammar Point that loses its Japanese Explanation", async () => {
      const { a, item, explanations } = await givenPoint({ examples: ["approved"], explanations: ["approved"] });
      await decideNow(a, { recordTable: "japaneseExplanation", recordId: explanations[0]!, outcome: "retired", decider: supervisor });
      expect(await a.isSuspended(item)).toBe(false);
      expect((await a.queue({ reason: "suspended" })).filter((e) => e.recordId === item)).toEqual([]);
    });

    it("asks for no top-up when a Japanese Explanation is approved, even while the point still lacks an Example", async () => {
      const { a, item, explanations } = await givenPoint({ examples: [], explanations: ["draft"] });
      await decideNow(a, { recordTable: "japaneseExplanation", recordId: explanations[0]!, outcome: "approved", decider: reviewer });
      expect(await a.rows("generationRequest", { targetId: item })).toEqual([]);
    });

    it("decides on a Japanese Explanation that is not there without failing", async () => {
      const { a } = await givenPoint({});
      await expect(decideNow(a, { recordTable: "japaneseExplanation", recordId: randomUUID(), outcome: "rejected", decider: supervisor })).resolves.toBeDefined();
    });

    it("approves a Grammar Point that has no Japanese Explanation", async () => {
      const { a, item } = await givenPoint({});
      await decideNow(a, { recordTable: "studyItem", recordId: item, outcome: "approved", decider: reviewer });
      expect((await a.rows("studyItem", { id: item }))[0]?.approval).toBe("approved");
    });
  });

  describe("the Matcher Rule check", () => {
    const NOMU: Token[] = [
      { surface: "飲む", reading: "のむ", lemma: "飲む", partOfSpeech: ["動詞", "一般"], conjugationForm: "終止形-一般", start: 0, end: 2 },
      { surface: "。", reading: "。", lemma: "。", partOfSpeech: ["補助記号", "句点"], conjugationForm: null, start: 2, end: 3 },
    ];

    it("passes when the rule matches every approved demonstrates-link Sentence and Example", async () => {
      const { a, item } = await givenPoint({ examples: ["approved"] }, (w) => w.demonstrates("走っている。", TABETEIRU));
      expect(await a.checkMatcherRule(item, TE_IRU)).toEqual([]);
    });

    it("fails for each approved demonstrates-link Sentence or Example the rule misses, and ignores draft links and Examples", async () => {
      const { a, item } = await givenPoint({ examples: ["draft"] }, (w) => {
        w.demonstrates("飲む。", NOMU);
        w.demonstrates("書く。", NOMU, "draft");
      });
      expect(await a.checkMatcherRule(item, TE_IRU)).toEqual([{ check: "matcher-rule", message: "The rule does not match the example 「飲む。」." }]);
      const viaExample = await givenPoint({ examples: ["approved"] });
      expect(await a.checkMatcherRule(viaExample.item, { pattern: [{ lemma: "飲む" }] })).toEqual([
        { check: "matcher-rule", message: "The rule does not match the example 「食べている。」." },
      ]);
    });

    it("fails when the Grammar Point has no approved Sentences to test the rule against", async () => {
      const { a, item } = await givenPoint({ examples: ["draft"] }, (w) => w.demonstrates("書く。", NOMU, "draft"));
      expect(await a.checkMatcherRule(item, TE_IRU)).toEqual([
        { check: "matcher-rule", message: "The Grammar Point has no approved Sentences to test the rule against." },
      ]);
    });
  });

  describe("Kanji facts", () => {
    const kanjiWorld = () => {
      const graph = emptyGraph();
      const kanji = (literal: string, grade: number | null, level: "N4" | null = null) =>
        graph.kanji.push({ id: randomUUID(), literal, grade, level });
      kanji("食", 2, "N4");
      kanji("曖", 8);
      kanji("薔", null);
      kanji("叶", 9);
      kanji("一", 1);
      kanji("乂", 0);
      return graph;
    };

    it("gives each Kanji of a text its current level and whether it is jōyō, and nothing for other characters", async () => {
      await h.seed(kanjiWorld());
      const facts = await h.authoring.kanjiFacts("食べ物の薔薇と曖昧な叶、一つの乂、ABC");
      expect(Object.fromEntries(facts)).toEqual({
        食: { level: "N4", joyo: true },
        曖: { level: null, joyo: true },
        薔: { level: null, joyo: false },
        叶: { level: null, joyo: false },
        一: { level: null, joyo: true },
        乂: { level: null, joyo: false },
      });
    });

    it("is empty for a text with no Kanji", async () => {
      expect((await h.authoring.kanjiFacts("たべる")).size).toBe(0);
    });
  });

  describe("Generation Requests and Runs", () => {
    it("is idempotent per target and kind while one is open or in review", async () => {
      const { a, item } = await given("approved");
      const first = await a.requestGeneration({ targetId: item, kind: "japanese_explanation", reason: "missing" });
      expect(await a.requestGeneration({ targetId: item, kind: "japanese_explanation", reason: "again" })).toEqual(first);
      await a.setGenerationStatus(first.id, "in review");
      expect((await a.requestGeneration({ targetId: item, kind: "japanese_explanation", reason: "again" })).id).toBe(first.id);
      expect((await a.requestGeneration({ targetId: item, kind: "answer_data", reason: "missing" })).id).not.toBe(first.id);
      await a.setGenerationStatus(first.id, "done");
      expect((await a.requestGeneration({ targetId: item, kind: "japanese_explanation", reason: "again" })).id).not.toBe(first.id);
    });

    it("lets only one run claim an open request until it is released", async () => {
      const { a, item } = await given("approved");
      const r = await a.requestGeneration({ targetId: item, kind: "japanese_explanation", reason: "missing" });
      expect(await a.claimGeneration(r.id)).toBe(true);
      expect(await a.claimGeneration(r.id)).toBe(false);
      await a.releaseGeneration(r.id);
      expect(await a.claimGeneration(r.id)).toBe(true);
    });

    it("does not queue a request that still has attempts left", async () => {
      const { a, item } = await given("approved");
      const request = await a.requestGeneration({ targetId: item, kind: "examples", reason: "manual" });
      await a.failAttempt(request.id);
      expect(await a.queue({ reason: "generation failed" })).toEqual([]);
    });

    it("lists decisions oldest first whatever order they were stored in", async () => {
      const { a, examples } = await given("draft");
      const row = (outcome: "approved" | "retired", at: string) => ({
        id: randomUUID(), recordTable: "example", recordId: examples[0]!, outcome, decider: supervisor, verdicts: [], reason: null, at: new Date(at),
      });
      await a.insert("approvalDecision", [row("retired", "2026-11-02T00:00:00Z"), row("approved", "2026-11-01T00:00:00Z")]);
      expect((await a.decisions(examples[0]!)).map((d) => d.outcome)).toEqual(["approved", "retired"]);
      expect(await a.approvalState(examples[0]!)).toBe("retired");
      expect(await a.approvalState(randomUUID())).toBeNull();
    });

    it("keeps a given verdict list as it was", async () => {
      const { a, examples } = await given("draft");
      const verdicts = [{ criterion: "natural", pass: true }];
      const d = await decideNow(a, { recordTable: "example", recordId: examples[0]!, outcome: "approved", decider: supervisor, verdicts });
      expect(d).toMatchObject({ verdicts });
    });

    it("records a decision on an Example that does not exist", async () => {
      const { a } = await given();
      const missing = randomUUID();
      await decideNow(a, { recordTable: "example", recordId: missing, outcome: "retired", decider: supervisor });
      expect(await a.approvalState(missing)).toBe("retired");
    });

    it("updates a provenance row without touching its licence", async () => {
      const { a, graph } = await given();
      const id = graph.provenance[0]!.id;
      await a.update("provenance", { id }, { author: "me" }, 1);
      expect((await a.rows("provenance", { id }))[0]?.author).toBe("me");
    });

    it("fails after the last attempt and queues it as generation failed", async () => {
      const { a, item } = await given("approved");
      const request = await a.requestGeneration({ targetId: item, kind: "examples", reason: "manual" });
      for (let i = 1; i < MAX_ATTEMPTS; i++) expect(await a.failAttempt(request.id)).toMatchObject({ attempts: i, status: "open" });
      expect(await a.failAttempt(request.id)).toMatchObject({ attempts: MAX_ATTEMPTS, status: "failed" });
      expect((await a.queue({ reason: "generation failed" })).map((e) => e.generationRequestId)).toContain(request.id);
      await expect(a.failAttempt(randomUUID())).rejects.toThrow(/no Generation Request/);
    });

    it("fails a request at once, whatever its attempts, and queues it as generation failed", async () => {
      const { a, item } = await given("approved");
      const request = await a.requestGeneration({ targetId: item, kind: "examples", reason: "manual" });
      expect(await a.failGeneration(request.id)).toMatchObject({ attempts: 0, status: "failed" });
      expect((await a.queue({ reason: "generation failed" })).map((e) => e.generationRequestId)).toContain(request.id);
      await expect(a.failGeneration(randomUUID())).rejects.toThrow(/no Generation Request/);
      await expect(a.failGeneration("x")).rejects.toThrow();
    });

    it("records a Generation Run", async () => {
      const { a, item } = await given("approved");
      const request = await a.requestGeneration({ targetId: item, kind: "examples", reason: "manual" });
      const run = await a.recordGenerationRun({ requestId: request.id, model: "sonnet", promptTemplateVersion: "p1", inputs: [item, "gloss"], tokens: 1200, cost: 0.004 });
      expect((await a.rows("generationRun", { id: run.id }))[0]).toEqual(run);
    });

    it("records the input and output tokens of a Generation Run when it has them", async () => {
      const { a, item } = await given("approved");
      const request = await a.requestGeneration({ targetId: item, kind: "examples", reason: "manual" });
      const split = await a.recordGenerationRun({ requestId: request.id, model: "m", promptTemplateVersion: "p1", inputs: [], tokens: 30, inputTokens: 20, outputTokens: 10, cost: 0 });
      const lump = await a.recordGenerationRun({ requestId: request.id, model: "m", promptTemplateVersion: "p1", inputs: [], tokens: 30, cost: 0 });
      expect([split.inputTokens, split.outputTokens, lump.inputTokens, lump.outputTokens]).toEqual([20, 10, null, null]);
      expect((await a.rows("generationRun", { id: split.id }))[0]).toEqual(split);
      expect((await a.rows("generationRun", { id: lump.id }))[0]).toEqual(lump);
    });

    it("groups the Generation Runs of a kind by request, for requests that ran since a time", async () => {
      const { a, item } = await given("approved");
      const old = await a.requestGeneration({ targetId: randomUUID(), kind: "batch-text", reason: "r" });
      const oldRun = await a.recordGenerationRun({ requestId: old.id, model: "m", promptTemplateVersion: "p1", inputs: [], tokens: 1, cost: 1 });
      const since = new Date(oldRun.at.getTime() + 500);
      const fresh = await a.requestGeneration({ targetId: randomUUID(), kind: "batch-text", reason: "r" });
      const first = await a.recordGenerationRun({ requestId: fresh.id, model: "m", promptTemplateVersion: "p1", inputs: [], tokens: 1, cost: 1 });
      const second = await a.recordGenerationRun({ requestId: fresh.id, model: "m", promptTemplateVersion: "p2", inputs: [], tokens: 2, cost: 2 });
      const other = await a.requestGeneration({ targetId: item, kind: "examples", reason: "r" });
      await a.recordGenerationRun({ requestId: other.id, model: "m", promptTemplateVersion: "p1", inputs: [], tokens: 1, cost: 1 });
      const grouped = await a.generationRunsSince("batch-text", since);
      expect(grouped.map((g) => g.request.id)).toEqual([fresh.id]);
      expect(grouped[0]!.runs.map((r) => r.id)).toEqual([first.id, second.id]);
      const keepsEarlierRuns = await a.generationRunsSince("batch-text", new Date(second.at.getTime()));
      expect(keepsEarlierRuns[0]!.runs).toHaveLength(2);
    });

    it("refuses a blank kind or an invalid time when grouping Generation Runs", async () => {
      const { a } = await given("approved");
      await expect(a.generationRunsSince(" ", new Date())).rejects.toThrow();
      await expect(a.generationRunsSince("batch-text", new Date("nope"))).rejects.toThrow();
    });
  });

  describe("the Content Approval queue", () => {
    it("filters by reason, Import Run and Generation Run, and drops resolved entries", async () => {
      const { a, item, importRun } = await given("approved");
      const request = await a.requestGeneration({ targetId: item, kind: "examples", reason: "manual" });
      const run = await a.recordGenerationRun({ requestId: request.id, model: "sonnet", promptTemplateVersion: "p1", inputs: [], tokens: 1, cost: 0 });
      const stale = await a.enqueue({ reason: "stale override", recordId: item, importRunId: importRun, detail: { field: "text" } });
      const tripped = await a.enqueue({ reason: "breaker tripped", importRunId: importRun });
      const failed = await a.enqueue({ reason: "generation failed", generationRunId: run.id });
      expect((await a.queue({ importRunId: importRun })).map((e) => e.id)).toEqual([stale.id, tripped.id]);
      expect((await a.queue({ importRunId: importRun, reason: "breaker tripped" })).map((e) => e.id)).toEqual([tripped.id]);
      expect((await a.queue({ generationRunId: run.id })).map((e) => e.id)).toEqual([failed.id]);
      expect((await a.queue({ importRunId: importRun }))[0]).toEqual(stale);
      await a.resolve(stale.id);
      expect((await a.queue({ importRunId: importRun })).map((e) => e.id)).toEqual([tripped.id]);
      expect((await a.queue()).map((e) => e.id)).toContain(failed.id);
    });
  });

};

const atomicity = (make: () => Promise<{ store: Store; graph: Graph | null; count: () => Promise<number> }>) => {
  it("rolls back every write when the work throws", async () => {
    const { store, count } = await make();
    const before = await count();
    const id = randomUUID();
    await expect(
      store.atomically(async (tx) => {
        await tx.insert("generationRequest", [{ id, targetId: id, kind: "examples", reason: "x", attempts: 0, status: "open" }]);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await count()).toBe(before);
  });
};

describe("fake authoring", () => {
  contract(async () => {
    const graph = emptyGraph();
    return {
      authoring: createFakeAuthoring(graph, tickingClock()),
      seed: async (rows) => {
        for (const [name, list] of Object.entries(rows)) (graph[name as keyof Graph] as object[]).push(...list);
      },
    };
  });
  atomicity(async () => {
    const graph = emptyGraph();
    return { store: memoryStore(graph), graph, count: async () => graph.generationRequest.length };
  });
});

describe("authoring, against Postgres", () => {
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

  contract(async () => ({ authoring: createAuthoring(db, tickingClock()), seed: (graph) => seedContentGraph(db, graph) }));
  atomicity(async () => ({
    store: postgresStore(db),
    graph: null,
    count: async () => (await postgresStore(db).rows("generationRequest")).length,
  }));

  it.runIf(process.env.TEST_DATABASE_URL)("lets exactly one of two connections save from the same version", async () => {
    const other = createDb(pg.url, { max: 1 });
    try {
      for (let round = 0; round < 25; round++) {
        const w = world("draft");
        await seedContentGraph(db, w.graph);
        const id = w.examples[0]!;
        const decide = (conn: Db) => createAuthoring(conn).decide({ recordTable: "example", recordId: id, expectedVersion: 1, outcome: "approved", decider: supervisor });
        const results = await Promise.allSettled([decide(db), decide(other)]);
        expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: expect.any(StaleVersionError) });
        expect(await createAuthoring(db).decisions(id)).toHaveLength(1);
      }
    } finally {
      await other.$client.end();
    }
  });

  it.runIf(process.env.TEST_DATABASE_URL)("refuses the second connection when the first commits while it waits", async () => {
    const other = createDb(pg.url, { max: 1 });
    try {
      const w = world("draft");
      await seedContentGraph(db, w.graph);
      const id = w.examples[0]!;
      let waiting: Promise<unknown> | undefined;
      await transaction(db, async (tx) => {
        await createAuthoring(tx).update("example", { id }, { hint: "first" }, 1);
        waiting = createAuthoring(other).update("example", { id }, { hint: "second" }, 1).catch((error: unknown) => error);
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(await waiting).toBeInstanceOf(StaleVersionError);
      expect((await createAuthoring(db).rows("example", { id }))[0]?.hint).toBe("first");
    } finally {
      await other.$client.end();
    }
  });

  it("refuses to change or delete an Approval Decision", async () => {
    await expect(db.execute("UPDATE content_graph.approval_decision SET reason = 'x'")).rejects.toThrow();
    await expect(db.execute("DELETE FROM content_graph.approval_decision")).rejects.toThrow();
  });
});
