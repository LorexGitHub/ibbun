import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { ContentGenerate, ContentReview } from "@ibbun/content-graph/jobs";
import { createFakeJobs, handler } from "@ibbun/jobs";
import { createFakeLlm, loadLlmConfig, type FakeLlmCall } from "@ibbun/llm";
import { createFakeNlp, type Token } from "@ibbun/nlp";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import type { NewPracticeText } from "@ibbun/progress";
import type { LearnerId } from "@ibbun/shared";
import { batchTextDrafts, batchTextValues, type BatchTextDraft } from "./index.ts";
import { practiceTextDrafts, practiceTextValues } from "../practice-text/index.ts";
import { DEFAULT_CONFIG } from "../../src/config.ts";
import { rubricFor } from "../../src/rubrics.ts";
import { reviewRun } from "../../src/review-job.ts";
import { DEFAULT_SAMPLING } from "../../sampling/config.ts";
import { createSampling } from "../../sampling/sampler.ts";
import { createMemoryStore } from "../../sampling/store.ts";

const learnerId = randomUUID() as LearnerId;
const tok = (surface: string): Token => ({ surface, lemma: surface, reading: surface, partOfSpeech: ["名詞", "普通名詞", "一般"], conjugation: null });
const nlp = createFakeNlp(["水", "みず", "を", "飲む", "酒", "。"].map(tok));

type Line = { text: string; translationEn: string; speaker?: "男" | "女" };
const WATER: Line[] = [{ text: "水を飲む。", translationEn: "I drink water." }];

type Plan = { given: "used" | "unused"; length: { min: number; max: number } };

const world = async (kind: "batch-text" | "practice-text", lines: Line[] = WATER, passage: { form?: "prose" | "dialogue"; questions?: { question: string; choices: string[]; answer: number }[] } = {}, opts: { episode?: 1 | 2; level?: "N5" | "N4" | "N3" | "N2" | "N1" | "unlevelled"; plan?: Plan } = {}) => {
  const graph = emptyGraph();
  const a = createFakeAuthoring(graph);
  const texts = createFakeTexts();
  const authored = randomUUID();
  graph.provenance.push({ id: authored, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const approved = { approval: "approved" as const, retired: false, provenanceId: authored };
  const word = (form: string, level: "N5" | "N1") => {
    const id = randomUUID();
    graph.studyItem.push({ id, type: "word", ...approved });
    graph.word.push({ studyItemId: id, priorityTags: [], usuallyKana: false });
    graph.wordForm.push({ id: randomUUID(), wordId: id, position: 0, text: form, ...approved });
    graph.levelCandidate.push({ id: randomUUID(), studyItemId: id, level, kind: "list", ...approved });
    return id;
  };
  word("水", "N5");
  word("飲む", "N5");
  word("酒", "N1");
  const drink = randomUUID();
  graph.studyItem.push({ id: drink, type: "grammar_point", ...approved });
  graph.grammarPoint.push({ studyItemId: drink, title: "〜を飲む", forms: [], formation: [], register: "neutral", meaning: "to drink something", notes: null, matcherRule: { pattern: [{ lemma: "飲む" }] } });

  const unused = randomUUID();
  graph.studyItem.push({ id: unused, type: "grammar_point", ...approved });
  graph.grammarPoint.push({ studyItemId: unused, title: "〜ほしい", forms: [], formation: [], register: "neutral", meaning: "to want", notes: null, matcherRule: { pattern: [{ lemma: "ほしい" }] } });
  const plan = opts.plan && { givenIds: [opts.plan.given === "used" ? drink : unused], length: opts.plan.length };

  const passageId = randomUUID();
  const at = "2026-11-15T09:00:00.000Z";
  let reason: string;
  if (kind === "batch-text") {
    const level = opts.level ?? "N5";
    if (opts.episode === 1) {
      await texts.record({ kind: "batch", learnerId, passageId, at, level, episode: 1, studyItemIds: [drink], episodeSummary: "ゆきが店に行った。", cast: ["ゆき"] });
    } else {
      await texts.record({ kind: "batch", learnerId, passageId: randomUUID(), at, level, episode: 1, studyItemIds: [drink], episodeSummary: "ゆきが店に行った。", cast: ["ゆき"] });
      await texts.record({ kind: "batch", learnerId, passageId, at, level, episode: 2, studyItemIds: [drink], episodeSummary: "ゆきが水を飲んだ。", cast: ["ゆき"], passageType: "memo" });
    }
    reason = `batch-text ${JSON.stringify({ learnerId, level, itemIds: [drink], plan })}`;
  } else {
    const record: NewPracticeText = { kind: "practice", learnerId, passageId, at, level: "N5", passageType: "any", length: "short", topic: "food" };
    const recorded = await texts.record(record);
    reason = `practice-text ${JSON.stringify({ learnerId, practiceTextId: recorded.id, plan })}`;
  }
  const request = await a.requestGeneration({ targetId: passageId, kind, reason });
  const run = await a.recordGenerationRun({ requestId: request.id, model: "gemma4:12b", promptTemplateVersion: "t/1", inputs: [], tokens: 10, cost: 0 });
  const generated = randomUUID();
  graph.provenance.push({ id: generated, source: { kind: "generated", model: "gemma4:12b", promptTemplateVersion: "t/1", generationRunId: run.id }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const draft = { approval: "draft" as const, retired: false, provenanceId: generated };
  graph.readingPassage.push({ id: passageId, title: "水", form: passage.form ?? "prose", comprehensionQuestions: passage.questions ?? [], ...draft });
  const sentences = lines.map((line, position) => {
    const id = randomUUID();
    graph.sentence.push({ id, text: line.text, translationEn: line.translationEn, tokens: [], unlevelledWordCount: 0, ...draft });
    graph.passageContainsSentence.push({ id: randomUUID(), passageId, sentenceId: id, position, speaker: line.speaker ?? null, ...draft });
    return id;
  });
  return { graph, a, texts, passageId, sentences, request, run };
};
type World = Awaited<ReturnType<typeof world>>;

const verdicts = (criteria: string[], failing: string[] = []) => (call: FakeLlmCall) => {
  void call;
  return {
    verdicts: criteria.map((criterion) => ({ criterion, pass: !failing.includes(criterion), note: failing.includes(criterion) ? `${criterion} is off` : "ok" })),
    confidence: 0.95,
    bothReadingsAcceptable: false,
  };
};
const BATCH = rubricFor("reading-passage").criteria;
const PRACTICE = rubricFor("practice-text").criteria;

const review = async (w: World, answer: (call: FakeLlmCall) => unknown) => {
  const jobs = createFakeJobs();
  const llm = createFakeLlm({ config: loadLlmConfig({}), answer });
  const progress = createFakeProgress();
  const sampling = createSampling({ store: createMemoryStore(), authoring: w.a, progress, jobs, config: DEFAULT_SAMPLING });
  const deps = { authoring: w.a, nlp, llm, jobs, config: DEFAULT_CONFIG, sampling, progress, texts: w.texts };
  const generated: unknown[] = [];
  await jobs.work([handler(ContentGenerate, async (p) => void generated.push(p)), handler(ContentReview, (p) => reviewRun(deps, p))]);
  await jobs.enqueue(ContentReview, { requestId: w.request.id, runId: w.run.id });
  await jobs.drain();
  return { llm, generated };
};

const approvals = (w: World) => ({
  passage: w.graph.readingPassage[0]!.approval,
  sentences: w.graph.sentence.filter((s) => (w.sentences as string[]).includes(s.id)).map((s) => s.approval),
  links: w.graph.passageContainsSentence.map((l) => l.approval),
});

describe("reviewing a Batch Text", () => {
  it("shows the reviewer the level, passage type, episode, the last episode's summary, the batch items and every Sentence", async () => {
    const { llm } = await review(await world("batch-text"), verdicts(BATCH));
    const prompt = llm.calls()[0]!.prompt;
    expect(prompt).toContain("JLPT Level of the batch: N5");
    expect(prompt).toContain("Passage type asked for: memo");
    expect(prompt).toContain("Episode: 2");
    expect(prompt).toContain("Cast: ゆき\nゆきが店に行った。");
    expect(prompt).toContain("- Grammar Point 〜を飲む");
    expect(prompt).toContain("水を飲む。 (I drink water.)");
  });

  it("approves the passage, its Sentences and their links as one unit, stores the tokens and finishes the request", async () => {
    const w = await world("batch-text");
    await review(w, verdicts(BATCH));
    expect(approvals(w)).toEqual({ passage: "approved", sentences: ["approved"], links: ["approved"] });
    expect(w.graph.sentence.find((s) => s.id === w.sentences[0])!.tokens.map((t) => t.surface)).toEqual(["水", "を", "飲む", "。"]);
    expect(w.graph.generationRequest.find((r) => r.id === w.request.id)!.status).toBe("done");
    expect((await w.a.decisions(w.passageId))[0]).toMatchObject({ outcome: "approved", decider: { kind: "reviewer", rubricVersion: "reading-passage/v2" } });
  });

  it("rejects the unit when the reviewer fails a criterion", async () => {
    const w = await world("batch-text");
    const { generated } = await review(w, verdicts(BATCH, ["consistency"]));
    expect(approvals(w)).toEqual({ passage: "rejected", sentences: ["rejected"], links: ["rejected"] });
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "consistency: consistency is off" }]);
  });

  it("rejects a passage that leaves out a batch item, or uses a Word above the level the Learner doesn't Know, without the reviewer", async () => {
    const w = await world("batch-text", [{ text: "酒。", translationEn: "Sake." }]);
    const { llm, generated } = await review(w, verdicts(BATCH));
    expect(llm.calls()).toHaveLength(0);
    expect(approvals(w).passage).toBe("rejected");
    expect(generated).toEqual([
      { requestId: w.request.id, feedback: "batch-item: The batch grammar point 〜を飲む does not appear. Use it.\nout-of-reach: 「酒」 is N1, above the text's level N5. Replace it." },
    ]);
  });

  it("reads a spelling shared by several JMdict Words as the easiest levelled one", async () => {
    const w = await world("batch-text");
    const other = randomUUID();
    w.graph.studyItem.push({ id: other, type: "word", approval: "approved", retired: false, provenanceId: w.graph.provenance[0]!.id });
    w.graph.wordForm.unshift({ id: randomUUID(), wordId: other, position: 0, text: "飲む", approval: "approved", retired: false, provenanceId: w.graph.provenance[0]!.id });
    await review(w, verdicts(BATCH));
    expect(approvals(w).passage).toBe("approved");
  });

  it("does nothing again once the passage is decided", async () => {
    const w = await world("batch-text");
    await review(w, verdicts(BATCH));
    const { llm } = await review(w, verdicts(BATCH));
    expect(llm.calls()).toHaveLength(0);
  });
});

describe("reviewing against what the generator was given", () => {
  const FIT = { given: "used", length: { min: 1, max: 20 } } as const;
  const rejection = async (w: World) => (await review(w, verdicts(BATCH))).generated;

  it("rejects a Batch Text that uses fewer than half of its earlier points, naming the missing ones", async () => {
    const w = await world("batch-text", WATER, {}, { plan: { ...FIT, given: "unused" } });
    expect(await rejection(w)).toEqual([{ requestId: w.request.id, feedback: "reuse: Only 0 of the 1 given items appear; use at least half. Missing: 「〜ほしい」." }]);
    expect(approvals(w).passage).toBe("rejected");
  });

  it("rejects a Batch Text outside the target length range", async () => {
    const w = await world("batch-text", WATER, {}, { plan: { ...FIT, length: { min: 50, max: 100 } } });
    expect(await rejection(w)).toEqual([{ requestId: w.request.id, feedback: "length: 5 characters; aim for 50–100." }]);
  });

  it("approves a Batch Text that reuses its earlier points and fits the range", async () => {
    const w = await world("batch-text", WATER, {}, { plan: FIT });
    await review(w, verdicts(BATCH));
    expect(approvals(w).passage).toBe("approved");
  });

  it("rejects a Practice Text that leaves out its weakest points, or is too long", async () => {
    const unused = await world("practice-text", WATER, {}, { plan: { ...FIT, given: "unused" } });
    const reuse = (await review(unused, verdicts(PRACTICE))).generated;
    expect(reuse).toEqual([{ requestId: unused.request.id, feedback: "reuse: Only 0 of the 1 given items appear; use at least half. Missing: 「〜ほしい」." }]);
    const long = await world("practice-text", WATER, {}, { plan: { ...FIT, length: { min: 1, max: 3 } } });
    expect((await review(long, verdicts(PRACTICE))).generated).toEqual([{ requestId: long.request.id, feedback: "length: 5 characters; aim for 1–3." }]);
  });

  it("approves a Practice Text that fits its plan", async () => {
    const w = await world("practice-text", WATER, {}, { plan: FIT });
    await review(w, verdicts(PRACTICE));
    expect(approvals(w).passage).toBe("approved");
  });

  it("still reviews a request made before the plan was kept, with neither check", async () => {
    const w = await world("batch-text", Array.from({ length: 100 }, () => WATER[0]!));
    await review(w, verdicts(BATCH));
    expect(approvals(w).passage).toBe("approved");
  });
});

describe("reviewing a Practice Text", () => {
  it("approves a passage, and says it has no questions", async () => {
    const w = await world("practice-text");
    const { llm } = await review(w, verdicts(PRACTICE));
    expect(llm.calls()[0]!.prompt).toContain("none: this is a passage");
    expect(approvals(w)).toEqual({ passage: "approved", sentences: ["approved"], links: ["approved"] });
  });
});

describe("batch text drafts and values", () => {
  const draft = (over: Partial<BatchTextDraft> = {}): BatchTextDraft => ({
    kind: "reading-passage",
    primary: { table: "readingPassage", id: "p" },
    records: [],
    passage: {} as BatchTextDraft["passage"],
    lines: [],
    learnerId,
    level: null,
    items: [],
    earlier: undefined,
    length: undefined,
    record: undefined,
    previous: undefined,
    ...over,
  });

  it("names an Unlevelled first episode with no record and no items as all none", () => {
    expect(batchTextValues(draft(), { failures: [], sentences: [], items: [] })).toEqual({
      level: "Unlevelled",
      passageType: "not recorded",
      episode: "not recorded",
      episodeSummary: "none: this is the first episode",
      items: "none",
      sentences: "",
    });
  });

  it("skips a run whose request reason is not a batch context, or whose passage is not a draft", async () => {
    const w = await world("batch-text");
    const odd = await w.a.requestGeneration({ targetId: randomUUID(), kind: "batch-text", reason: "practice-text {}" });
    const oddRun = await w.a.recordGenerationRun({ requestId: odd.id, model: "gemma4:12b", promptTemplateVersion: "t/1", inputs: [], tokens: 1, cost: 0 });
    expect(await batchTextDrafts(w.a, w.texts, oddRun.id)).toEqual([]);
    w.graph.readingPassage[0]!.approval = "approved";
    expect(await batchTextDrafts(w.a, w.texts, w.run.id)).toEqual([]);
  });

  it("drafts an Unlevelled batch as having no level, and a first episode as having no previous one", async () => {
    const first = await world("batch-text", WATER, {}, { episode: 1 });
    expect(await batchTextDrafts(first.a, first.texts, first.run.id)).toEqual([expect.objectContaining({ level: "N5", previous: undefined })]);
    const unlevelled = await world("batch-text", WATER, {}, { level: "unlevelled" });
    expect(await batchTextDrafts(unlevelled.a, unlevelled.texts, unlevelled.run.id)).toEqual([expect.objectContaining({ level: null, previous: expect.anything(), record: expect.anything() })]);
  });
});

describe("a text that fails only because a Word's level looks wrong", () => {
  const SAKE: Line[] = [{ text: "水を飲む酒。", translationEn: "Sake to drink with water." }];
  const wordLevels = (levelLooksWrong: boolean, confidence = 0.9) => (call: FakeLlmCall) =>
    call.prompt.includes("Words that fail the level check")
      ? { words: [{ surface: "酒", levelLooksWrong, note: levelLooksWrong ? "酒 is everyday vocabulary" : "N1 is right" }], confidence }
      : verdicts(BATCH)(call);

  it("escalates the Word instead of rejecting the text, and leaves the text a draft", async () => {
    const w = await world("batch-text", SAKE);
    const sake = w.graph.wordForm.find((f) => f.text === "酒")!.wordId;
    const { llm, generated } = await review(w, wordLevels(true));
    expect(llm.calls().map((c) => c.role)).toEqual(["reviewer"]);
    expect(approvals(w)).toEqual({ passage: "draft", sentences: ["draft"], links: ["draft"] });
    expect(generated).toEqual([]);
    expect(w.graph.queueEntry.filter((e) => !e.resolved).map((e) => [e.reason, e.recordId])).toEqual([["escalated", sake], ["escalated", w.passageId]]);
    expect(w.graph.queueEntry.find((e) => e.recordId === sake)!.detail).toMatchObject({ from: "out-of-reach", level: "N1", textId: w.passageId });
    expect(w.graph.generationRequest.find((r) => r.id === w.request.id)!.status).toBe("in review");
  });

  it("rejects the text as before when the Word's level is right", async () => {
    const w = await world("batch-text", SAKE);
    const { generated } = await review(w, wordLevels(false));
    expect(approvals(w).passage).toBe("rejected");
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "out-of-reach: 「酒」 is N1, above the text's level N5. Replace it." }]);
    expect(w.graph.queueEntry.filter((e) => e.reason === "escalated")).toEqual([]);
  });

  it("rejects the text when the reviewer is not sure of its answer", async () => {
    const w = await world("batch-text", SAKE);
    await review(w, wordLevels(true, 0.2));
    expect(approvals(w).passage).toBe("rejected");
  });

  it("does the same for a Practice Text", async () => {
    const w = await world("practice-text", SAKE);
    await review(w, (call) => (call.prompt.includes("Words that fail the level check") ? { words: [{ surface: "酒", levelLooksWrong: true, note: "wrong" }], confidence: 0.9 } : verdicts(PRACTICE)(call)));
    expect(approvals(w).passage).toBe("draft");
  });
});

describe("what the reviewer is told of a recorded text", () => {
  it("continues from the episode just before, and names the level and the recorded passage type", async () => {
    const w = await world("batch-text");
    const [draft] = await batchTextDrafts(w.a, w.texts, w.run.id);
    expect(draft!.previous).toMatchObject({ episode: 1, episodeSummary: "ゆきが店に行った。" });
    expect(batchTextValues(draft!, { failures: [], sentences: [], items: [] })).toMatchObject({ level: "N5", passageType: "memo" });
  });

  it("continues from the newest record of the episode before, when there are several", async () => {
    const w = await world("batch-text");
    const learnerId = JSON.parse(w.request.reason.slice("batch-text ".length)).learnerId;
    await w.texts.record({ kind: "batch", learnerId, passageId: randomUUID(), at: "2026-11-15T10:00:00.000Z", level: "N5", episode: 1, studyItemIds: JSON.parse(w.request.reason.slice("batch-text ".length)).itemIds, episodeSummary: "ゆきが家に帰った。", cast: ["ゆき"] });
    const [draft] = await batchTextDrafts(w.a, w.texts, w.run.id);
    expect(draft!.previous).toMatchObject({ episode: 1, episodeSummary: "ゆきが家に帰った。" });
  });

  it("names a Practice Text's topic, or none chosen", async () => {
    const w = await world("practice-text");
    const [draft] = await practiceTextDrafts(w.a, w.texts, w.run.id);
    expect(practiceTextValues(draft!)).toMatchObject({ topic: "food" });
    expect(practiceTextValues({ ...draft!, record: { ...draft!.record, topic: undefined } })).toMatchObject({ topic: "none chosen" });
  });

  it("skips a Practice Text request whose record is gone", async () => {
    const w = await world("practice-text");
    const request = w.graph.generationRequest.find((r) => r.id === w.request.id)!;
    const { learnerId } = JSON.parse(request.reason.slice("practice-text ".length));
    request.reason = `practice-text ${JSON.stringify({ learnerId, practiceTextId: randomUUID() })}`;
    expect(await practiceTextDrafts(w.a, w.texts, w.run.id)).toEqual([]);
  });
});
