import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { ContentGenerate, ContentReview } from "@ibbun/content-graph/jobs";
import { createFakeJobs, handler } from "@ibbun/jobs";
import { createFakeLlm, loadLlmConfig, type FakeLlmCall } from "@ibbun/llm";
import { createFakeNlp, type Token } from "@ibbun/nlp";
import type { NewBatchText } from "@ibbun/progress";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import type { LearnerId } from "@ibbun/shared";
import { batchTextDrafts } from "./index.ts";
import { DEFAULT_CONFIG } from "../../src/config.ts";
import { reviewRun } from "../../src/review-job.ts";
import { rubricFor } from "../../src/rubrics.ts";
import { DEFAULT_SAMPLING } from "../../sampling/config.ts";
import { createSampling } from "../../sampling/sampler.ts";
import { createMemoryStore } from "../../sampling/store.ts";

const learnerId = randomUUID() as LearnerId;
const tok = (surface: string, conjugation: Token["conjugation"] = null): Token => ({ surface, lemma: surface, reading: surface, partOfSpeech: ["名詞", "普通名詞", "一般"], conjugation });
const WATER = ["水", "を", "飲む", "。"].map((s) => tok(s));
const SWIM = ["水", "を", "飲む", "。"].map((s) => tok(s)).concat(tok("泳ぐ", { type: "五段-ガ行", form: "連用形-撥音便" }));

type Options = { text?: string; length?: { min: number; max: number }; attempts?: number; story?: NewBatchText["story"] };

const world = async ({ text = "水を飲む。", length = { min: 1, max: 20 }, attempts = 0, story }: Options = {}) => {
  const graph = emptyGraph();
  const a = createFakeAuthoring(graph);
  const texts = createFakeTexts();
  const authored = randomUUID();
  graph.provenance.push({ id: authored, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const approved = { approval: "approved" as const, retired: false, provenanceId: authored };
  const word = (form: string, level: "N5" | "N1") => {
    const id = randomUUID();
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...approved });
    graph.wordForm.push({ id: randomUUID(), wordId: id, position: 0, text: form, ...approved });
    graph.levelCandidate.push({ id: randomUUID(), studyItemId: id, level, kind: "list", ...approved });
  };
  word("水", "N5");
  word("飲む", "N5");
  word("魔王", "N1");
  const drink = randomUUID();
  graph.studyItem.push({ id: drink, type: "grammar_point", ...approved });
  graph.grammarPoint.push({ studyItemId: drink, title: "〜を飲む", forms: [], formation: [], register: "neutral", meaning: "to drink something", notes: null, matcherRule: { pattern: [{ lemma: "飲む" }] } });

  const passageId = randomUUID();
  await texts.record({ kind: "batch", learnerId, passageId, at: "2026-11-15T09:00:00.000Z", level: "N5", episode: 1, studyItemIds: [drink], episodeSummary: "", cast: [], ...(story && { story }) });
  const reason = `batch-text ${JSON.stringify({ learnerId, level: "N5", itemIds: [drink], plan: { givenIds: [], length } })}`;
  const request = await a.requestGeneration({ targetId: passageId, kind: "batch-text", reason });
  graph.generationRequest.find((r) => r.id === request.id)!.attempts = attempts;
  const run = await a.recordGenerationRun({ requestId: request.id, model: "moonshotai.kimi-k2.5", promptTemplateVersion: "batch-text/1", inputs: [], tokens: 10, cost: 0 });
  const generated = randomUUID();
  graph.provenance.push({ id: generated, source: { kind: "generated", model: "moonshotai.kimi-k2.5", promptTemplateVersion: "batch-text/1", generationRunId: run.id }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const draft = { approval: "draft" as const, retired: false, provenanceId: generated };
  graph.readingPassage.push({ id: passageId, title: "水", form: "prose", comprehensionQuestions: [], ...draft });
  const sentenceId = randomUUID();
  graph.sentence.push({ id: sentenceId, text, translationEn: null, tokens: [], unlevelledWordCount: 0, ...draft });
  graph.passageContainsSentence.push({ id: randomUUID(), passageId, sentenceId, position: 0, speaker: null, ...draft });
  return { graph, a, texts, passageId, sentenceId, request, run, drink };
};
type World = Awaited<ReturnType<typeof world>>;

const CLEAN = () => ({ problems: [] });
const FLAGGED = () => ({ problems: [{ sentence: "水を飲む。", why: "the sentence makes no sense" }] });

const review = async (w: World, answer: (call: FakeLlmCall) => unknown = CLEAN, tokens: Token[] = WATER) => {
  const jobs = createFakeJobs();
  const llm = createFakeLlm({ config: loadLlmConfig({}), answer });
  const progress = createFakeProgress();
  const sampling = createSampling({ store: createMemoryStore(), authoring: w.a, progress, jobs, config: DEFAULT_SAMPLING });
  const deps = { authoring: w.a, nlp: createFakeNlp(tokens), llm, jobs, config: DEFAULT_CONFIG, sampling, progress, texts: w.texts };
  const generated: unknown[] = [];
  await jobs.work([handler(ContentGenerate, async (p) => void generated.push(p)), handler(ContentReview, (p) => reviewRun(deps, p))]);
  await jobs.enqueue(ContentReview, { requestId: w.request.id, runId: w.run.id });
  await jobs.drain();
  return { llm, generated };
};

const asFix = (w: World, text: string) => {
  const request = w.graph.generationRequest.find((r) => r.id === w.request.id)!;
  request.reason = request.reason.replace(/\}\}$/, "},\"fixed\":true}");
  w.graph.sentence.find((s) => s.id === w.sentenceId)!.text = text;
  request.status = "in review";
};

const state = (w: World) => ({
  passage: w.graph.readingPassage[0]!.approval,
  sentence: w.graph.sentence.find((s) => s.id === w.sentenceId)!.approval,
  link: w.graph.passageContainsSentence[0]!.approval,
  status: w.graph.generationRequest.find((r) => r.id === w.request.id)!.status,
});

const confidenceOf = async (w: World) => (await w.texts.batchTexts(learnerId))[0]!.confidence;

describe("the Batch Text rubric", () => {
  const rubric = rubricFor("batch-text");

  it("asks only for wrong conjugations, a Grammar Point with the wrong meaning, and contradictions", () => {
    expect(rubric.version).toBe("batch-text/v2");
    expect(rubric.criteria).toEqual(["conjugation", "grammar-meaning", "logic"]);
    expect(rubric.template).toContain("never rewrite");
  });
});

describe("what a Batch Text's review reads", () => {
  it("never the whole provenance table, which holds a row for every dictionary entry", async () => {
    const w = await world();
    const pick = vi.spyOn(w.a, "pick");
    const rows = vi.spyOn(w.a, "rows");
    await review(w);
    expect(state(w).status).toBe("done");
    const whole = [...pick.mock.calls.map(([table, , where]) => ({ table, where })), ...rows.mock.calls.map(([table, where]) => ({ table, where }))];
    expect(whole.filter(({ where }) => !where || Object.keys(where).length === 0)).toEqual([]);
  });
});

describe("a Batch Text that fails the checks", () => {
  it("reports a batch Grammar Point that has no Matcher Rule", async () => {
    const w = await world();
    w.graph.grammarPoint[0]!.matcherRule = null;
    const { llm, generated } = await review(w);
    expect(llm.calls()).toHaveLength(0);
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "batch-item: The batch grammar point 〜を飲む has no Matcher Rule, so its use cannot be checked." }]);
    expect(state(w).passage).toBe("draft");
  });

  it("goes back to the writer with the failures as feedback, without asking the reviewer", async () => {
    const w = await world({ length: { min: 50, max: 100 } });
    const { llm, generated } = await review(w);
    expect(llm.calls()).toHaveLength(0);
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "length: 5 characters; aim for 50–100." }]);
    expect(state(w)).toEqual({ passage: "draft", sentence: "draft", link: "draft", status: "open" });
  });

  it("names a missing batch Grammar Point", async () => {
    const w = await world({ text: "水。" });
    const { generated } = await review(w);
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "batch-item: The batch grammar point 〜を飲む does not appear. Use it." }]);
  });

  it("names a Blind Spot without correcting it", async () => {
    const w = await world({ text: "水を飲む泳ぐ。" });
    const { generated } = await review(w, CLEAN, SWIM);
    expect(generated).toEqual([{ requestId: w.request.id, feedback: expect.stringContaining("blind-spot: The sentence 「水を飲む泳ぐ。」 contains a known mistake: a wrong 泳ぐ conjugation.") }]);
  });

  it("leaves the batch with no Batch Text and queues the failure when no retries are left", async () => {
    const w = await world({ length: { min: 50, max: 100 }, attempts: 2 });
    const { generated } = await review(w);
    expect(generated).toEqual([]);
    expect(state(w)).toEqual({ passage: "draft", sentence: "draft", link: "draft", status: "failed" });
    expect(await confidenceOf(w)).toBeNull();
    expect(w.graph.queueEntry.filter((e) => e.reason === "generation failed").map((e) => e.generationRequestId)).toEqual([w.request.id]);
  });
});

describe("a Batch Text the reviewer finds clean", () => {
  it("shows the reviewer the level, the Grammar Points and the sentences, and records the call as a Generation Run", async () => {
    const w = await world();
    const { llm } = await review(w);
    expect(llm.calls().map((c) => c.role)).toEqual(["reviewer"]);
    const prompt = llm.calls()[0]!.prompt;
    expect(prompt).toContain("JLPT level N5");
    expect(prompt).toContain("- 〜を飲む: to drink something");
    expect(prompt).toContain("水を飲む。");
    const runs = w.graph.generationRun.filter((r) => r.id !== w.run.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ requestId: w.request.id, promptTemplateVersion: "batch-text/v2", inputs: [w.drink] });
    expect(runs[0]!.model).not.toBe("moonshotai.kimi-k2.5");
    expect(runs[0]!.tokens).toBeGreaterThan(0);
  });

  it("calls an Unlevelled batch Unlevelled", async () => {
    const w = await world();
    const request = w.graph.generationRequest.find((r) => r.id === w.request.id)!;
    request.reason = request.reason.replace('"level":"N5"', '"level":"unlevelled"');
    const { llm } = await review(w);
    expect(llm.calls()[0]!.prompt).toContain("JLPT level Unlevelled");
  });

  it("is High, becomes visible, and has no Approval Decision", async () => {
    const w = await world();
    await review(w);
    expect(await confidenceOf(w)).toBe("high");
    expect(state(w)).toEqual({ passage: "approved", sentence: "approved", link: "approved", status: "done" });
    expect(await w.a.decisions(w.passageId)).toEqual([]);
    expect(w.graph.sentence[0]!.tokens.map((t) => t.surface)).toEqual(["水", "を", "飲む", "。"]);
  });

  it("is not sampled", async () => {
    const w = await world();
    await review(w);
    expect(w.graph.queueEntry).toEqual([]);
  });

  it("does nothing again once it is shown", async () => {
    const w = await world();
    await review(w);
    const { llm } = await review(w);
    expect(llm.calls()).toHaveLength(0);
    expect(await confidenceOf(w)).toBe("high");
  });

  it("finishes the showing when it stopped after the Confidence was stored", async () => {
    const w = await world();
    const [text] = await w.texts.batchTexts(learnerId);
    await w.texts.setConfidence(learnerId, text!.id, "medium");
    const { llm } = await review(w);
    expect(llm.calls()).toHaveLength(0);
    expect(await confidenceOf(w)).toBe("medium");
    expect(state(w).passage).toBe("approved");
  });
});

describe("a Batch Text with a story", () => {
  const story = {
    worldId: "demon-king-job",
    worldDescription: "a modern town where a retired demon king works an ordinary job",
    placeId: "convenience-store",
    shapeId: "misunderstanding",
    themeWords: [{ text: "魔王", reading: "まおう", meaning: "demon king" }],
    names: [],
  };
  const text = "魔王水を飲む。";
  const DEMON = [tok("魔王"), ...WATER];

  it("may use its theme words and its names above the level", async () => {
    for (const words of [story, { ...story, themeWords: [], names: [{ text: "魔王", reading: "まおう" }] }]) {
      const w = await world({ text, story: words });
      await review(w, CLEAN, DEMON);
      expect(await confidenceOf(w)).toBe("high");
    }
  });

  it("sends the same word back when the record has no story", async () => {
    const w = await world({ text });
    const { generated } = await review(w, CLEAN, DEMON);
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "out-of-reach: 「魔王」 is N1, above the text's level N5. Replace it." }]);
  });

  it("names its World to the reviewer, and an older text's World is everyday life", async () => {
    const { llm } = await review(await world({ text, story }), CLEAN, DEMON);
    expect(llm.calls()[0]!.prompt).toContain("World: a modern town where a retired demon king works an ordinary job.");
    const older = await review(await world());
    expect(older.llm.calls()[0]!.prompt).toContain("World: everyday life as it really is.");
  });
});

describe("a Batch Text the reviewer flags", () => {
  it("is sent to the writer once as a fix, with the problems as feedback, and stays hidden", async () => {
    const w = await world();
    const { generated } = await review(w, FLAGGED);
    expect(generated).toEqual([{ requestId: w.request.id, feedback: "「水を飲む。」: the sentence makes no sense", feedbackSource: "review" }]);
    expect(state(w)).toEqual({ passage: "draft", sentence: "draft", link: "draft", status: "in review" });
    expect(await confidenceOf(w)).toBeNull();
  });

  it("keeps only as many problems as the feedback can hold", async () => {
    const w = await world();
    const problems = Array.from({ length: 20 }, () => ({ sentence: "s".repeat(300), why: "x".repeat(300) }));
    const { generated } = await review(w, () => ({ problems }));
    const { feedback } = (generated as { feedback: string }[])[0]!;
    expect(feedback.length).toBeLessThanOrEqual(5000);
    expect(feedback.split("\n").length).toBeLessThan(20);
  });

  it.each([
    ["keeps every problem that fits exactly", 160, 9],
    ["drops the problem that is one character over", 161, 8],
  ])("%s", async (_, last, kept) => {
    const w = await world();
    const line = (length: number) => ({ sentence: "s".repeat(length - 4 - 1), why: "x" });
    const full = Array.from({ length: 8 }, () => ({ sentence: "s".repeat(300), why: "x".repeat(300) }));
    const { generated } = await review(w, () => ({ problems: [...full, line(last)] }));
    const { feedback } = (generated as { feedback: string }[])[0]!;
    expect(feedback.split("\n")).toHaveLength(kept);
    expect(feedback.length).toBeLessThanOrEqual(5000);
  });

  it("is Medium when the fix passes the checks, without asking the reviewer again", async () => {
    const w = await world();
    asFix(w, "水を飲む。");
    const { llm } = await review(w, FLAGGED);
    expect(llm.calls()).toHaveLength(0);
    expect(await confidenceOf(w)).toBe("medium");
    expect(state(w)).toEqual({ passage: "approved", sentence: "approved", link: "approved", status: "done" });
    expect(await w.a.decisions(w.passageId)).toEqual([]);
  });

  it("is Low and still shown when the fix fails the checks", async () => {
    const w = await world({ length: { min: 50, max: 100 } });
    asFix(w, "水を飲む。");
    const { generated } = await review(w);
    expect(generated).toEqual([]);
    expect(await confidenceOf(w)).toBe("low");
    expect(state(w)).toEqual({ passage: "approved", sentence: "approved", link: "approved", status: "done" });
  });

  it("has no Batch Text when the fix leaves out a batch Grammar Point", async () => {
    const w = await world({ text: "水。" });
    asFix(w, "水。");
    await review(w);
    expect(await confidenceOf(w)).toBeNull();
    expect(state(w)).toEqual({ passage: "draft", sentence: "draft", link: "draft", status: "failed" });
    expect(w.graph.queueEntry.map((e) => e.reason)).toEqual(["generation failed"]);
  });
});

describe("a reviewer answer that cannot be read", () => {
  const unreadable = () => ({ problems: "none" });
  const tooMany = () => ({ problems: Array.from({ length: 21 }, () => ({ sentence: "a", why: "b" })) });

  it("is retried once, and the second answer counts", async () => {
    const w = await world();
    let calls = 0;
    const { llm } = await review(w, () => (++calls === 1 ? unreadable() : CLEAN()));
    expect(llm.calls()).toHaveLength(2);
    expect(await confidenceOf(w)).toBe("high");
    expect(w.graph.generationRun.filter((r) => r.id !== w.run.id)).toHaveLength(2);
  });

  it.each([["a wrong shape", unreadable], ["more than 20 problems", tooMany]])("is a failed review, never 'no problems', after %s twice", async (_, answer) => {
    const w = await world();
    const { llm, generated } = await review(w, answer);
    expect(llm.calls()).toHaveLength(2);
    expect(generated).toEqual([]);
    expect(await confidenceOf(w)).toBeNull();
    expect(state(w)).toEqual({ passage: "draft", sentence: "draft", link: "draft", status: "failed" });
    expect(w.graph.queueEntry.map((e) => e.reason)).toEqual(["generation failed"]);
    expect(w.graph.generationRun.filter((r) => r.id !== w.run.id)).toHaveLength(2);
  });

  it("rejects an unknown key in a problem", async () => {
    const w = await world();
    await review(w, () => ({ problems: [{ sentence: "a", why: "b", fix: "c" }] }));
    expect(await confidenceOf(w)).toBeNull();
  });
});

describe("loading a Batch Text draft", () => {
  it("reads the level, the batch and earlier points, the length range and whether it is a fix", async () => {
    const w = await world({ length: { min: 3, max: 9 } });
    expect(await batchTextDrafts(w.a, w.texts, w.run.id)).toEqual([expect.objectContaining({ kind: "batch-text", level: "N5", length: { min: 3, max: 9 }, earlier: [], fixed: false, requestId: w.request.id })]);
    asFix(w, "水を飲む。");
    expect(await batchTextDrafts(w.a, w.texts, w.run.id)).toEqual([expect.objectContaining({ fixed: true })]);
  });

  it("reads an Unlevelled batch as having no level", async () => {
    const w = await world();
    const request = w.graph.generationRequest.find((r) => r.id === w.request.id)!;
    request.reason = request.reason.replace('"level":"N5"', '"level":"unlevelled"');
    expect(await batchTextDrafts(w.a, w.texts, w.run.id)).toEqual([expect.objectContaining({ level: null })]);
  });

  it("skips a request that is not a Batch Text, and a passage that is no longer a draft", async () => {
    const w = await world();
    w.graph.generationRequest.find((r) => r.id === w.request.id)!.reason = "practice-text {}";
    expect(await batchTextDrafts(w.a, w.texts, w.run.id)).toEqual([]);
    const shown = await world();
    shown.graph.readingPassage[0]!.approval = "approved";
    expect(await batchTextDrafts(shown.a, shown.texts, shown.run.id)).toEqual([]);
  });

  it("fails loudly when the Batch Text record is missing, or the request has no plan", async () => {
    const w = await world();
    const request = w.graph.generationRequest.find((r) => r.id === w.request.id)!;
    const reason = request.reason;
    request.targetId = randomUUID();
    w.graph.readingPassage[0]!.id = request.targetId;
    await expect(batchTextDrafts(w.a, w.texts, w.run.id)).rejects.toThrow(/wrote no Batch Text record/);
    request.reason = reason.replace(/,"plan":\{.*\}\}$/, "}");
    await expect(batchTextDrafts(w.a, w.texts, w.run.id)).rejects.toThrow(/bad context/);
  });
});
