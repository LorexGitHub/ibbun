import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring } from "@ibbun/content-graph/testing";
import { BatchTextGenerate, ContentGenerate } from "@ibbun/content-graph/jobs";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeLlm, loadLlmConfig } from "@ibbun/llm";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { parseStrict } from "../../parse.ts";
import { contentGeneration } from "../../server/generate.ts";
import { world } from "../../server/world.testing.ts";
import { contextOf } from "./context.ts";
import { PARTS } from "./prompt/parts/index.ts";
import { POINTS } from "./prompt/index.ts";
import { keepLines } from "./prompt/story-lines.ts";

const learnerId = parseStrict(LearnerId, randomUUID(), "learner id");
const [IS, TOPIC, OBJECT, ...MORE] = Object.keys(POINTS).filter((key) => !key.includes(":")).slice(0, 10).map((id) => parseStrict(StudyItemId, id, "study item id")) as [StudyItemId, StudyItemId, StudyItemId, ...StudyItemId[]];

type Answer = { title: string; text: string };
const FIRST: Answer = { title: "かいもの", text: "ゆきはパンを食べる。たろうは「いいですね。」と言った。" };

const setup = ({ retries = 2, dailyTokenBudget = 1_000_000 }: { retries?: number; dailyTokenBudget?: number } = {}) => {
  const w = world();
  for (const [i, id] of [IS, TOPIC, OBJECT, ...MORE].entries()) {
    w.graph.studyItem.push({ id, type: "grammar_point", ...w.life });
    w.graph.grammarPoint.push({
      studyItemId: id, title: `point ${i}`, forms: [{ text: "ます", register: "polite" }], formation: ["stem + ます"],
      register: "polite", meaning: `meaning ${i}`, notes: null, matcherRule: null,
    });
    w.graph.levelCandidate.push({ id: randomUUID(), studyItemId: id, level: "N5", kind: "list", ...w.life });
  }
  let time = Date.parse("2026-11-06T09:00:00Z");
  const clock = { now: () => new Date((time += 1000)), newId: randomUUID };
  const auth = createFakeAuthoring(w.graph, clock);
  const jobs = createFakeJobs();
  const progress = createFakeProgress();
  const texts = createFakeTexts();
  const calls: { role: string; system: string; prompt: string }[] = [];
  const answers: Answer[] = [];
  const llm = createFakeLlm({
    config: loadLlmConfig({}),
    answer: (call) => {
      calls.push(call);
      return answers.shift() ?? FIRST;
    },
  });
  const generation = contentGeneration({ auth, llm, jobs, progress, texts, config: { dailyTokenBudget, batchTextShare: 0.5, batchTextRetries: retries }, now: clock.now });
  const ready = jobs.work(generation.handlers);
  const pick = async (itemIds: StudyItemId[] = [IS, TOPIC, OBJECT], level: "N5" | "unlevelled" = "N5") => {
    await ready;
    await jobs.enqueue(BatchTextGenerate, { learnerId, level, itemIds: itemIds as [StudyItemId, ...StudyItemId[]] });
    await jobs.drain();
  };
  const request = async () => (await auth.rows("generationRequest", { kind: "batch-text" }))[0]!;
  const returned = async (feedback: string, feedbackSource?: "checks" | "review") => {
    const { id } = await request();
    await jobs.enqueue(ContentGenerate, { requestId: id, feedback, ...(feedbackSource ? { feedbackSource } : {}) });
    await jobs.drain();
  };
  const own = async () => (await texts.batchTexts(learnerId))[0]!;
  const failed = async () => (await auth.failAttempt((await request()).id)).status;
  const lines = async () => {
    const { targetId } = await request();
    const links = (await auth.rows("passageContainsSentence", { passageId: targetId })).filter((l) => !l.retired).sort((a, b) => a.position - b.position);
    return Promise.all(links.map(async (l) => (await auth.rows("sentence", { id: l.sentenceId }))[0]!.text));
  };
  return { ...w, auth, jobs, progress, texts, calls, answers, generation, pick, request, returned, failed, lines, own };
};

describe("batch-text.generate", () => {
  it("writes a draft Reading Passage and the Batch Text record, then hands the draft to review", async () => {
    const t = setup();
    await t.pick();

    const request = await t.request();
    expect(request).toMatchObject({ status: "in review", attempts: 0 });
    const [draft] = await t.auth.rows("readingPassage", { id: request.targetId });
    expect(draft).toMatchObject({ title: "かいもの", form: "prose", approval: "draft", retired: false });
    expect(await t.lines()).toEqual(["ゆきはパンを食べる。", "たろうは「いいですね。」と言った。"]);
    expect(await t.texts.batchTexts(learnerId)).toMatchObject([
      { passageId: request.targetId, level: "N5", episode: 1, studyItemIds: [IS, TOPIC, OBJECT], episodeSummary: "", cast: [], confidence: null },
    ]);
    expect(t.jobs.pending()).toEqual(["content.review"]);
  });

  it("writes with the generator and the Batch Text prompt, with no cast or story so far", async () => {
    const t = setup();
    await t.pick();

    expect(t.calls).toHaveLength(1);
    const [call] = t.calls;
    expect(call!.role).toBe("generator");
    expect(call!.prompt).toContain(`Grammar Point: ${POINTS[IS]!.form}`);
    expect(call!.prompt).toContain("Two named characters");
    expect(call!.prompt).toMatch(/JLPT N5 or easier/);
    expect(call!.prompt).not.toMatch(/episode|cast|story so far/i);
  });

  it("records a Generation Run with model, tokens and cost, and the template version on the provenance", async () => {
    const t = setup();
    await t.pick();

    const request = await t.request();
    const [run] = await t.auth.rows("generationRun", { requestId: request.id });
    expect(run).toMatchObject({ model: expect.any(String), promptTemplateVersion: "batch-text/5" });
    expect(run!.tokens).toBeGreaterThan(0);
    expect(run!.cost).toBeGreaterThanOrEqual(0);
    const [draft] = await t.auth.rows("readingPassage", { id: request.targetId });
    const [provenance] = await t.auth.rows("provenance", { id: draft!.provenanceId });
    expect(provenance).toMatchObject({ source: { kind: "generated", generationRunId: run!.id }, licence: "ibbun" });
    expect(provenance!.inputs).toEqual(expect.arrayContaining([IS, TOPIC, OBJECT]));
  });

  it("asks for no level limit on an Unlevelled batch", async () => {
    const t = setup();
    await t.pick([IS, TOPIC, OBJECT], "unlevelled");
    expect(t.calls[0]!.prompt).toContain("Use only common grammar");
    expect(await t.texts.batchTexts(learnerId)).toMatchObject([{ level: "unlevelled" }]);
  });

  it("walks write, check failure, retry, pass: the failures are fed back and the same text is rewritten", async () => {
    const t = setup();
    await t.pick();
    const first = await t.request();

    expect(await t.failed()).toBe("open");
    t.answers.push({ title: "かいもの", text: "ゆきはパンを食べる。たろうはみずを飲む。" });
    await t.returned("batch-item: The batch grammar point point 1 does not appear. Use it.");

    expect(t.calls).toHaveLength(2);
    expect(t.calls[1]!.role).toBe("generator");
    expect(t.calls[1]!.prompt).toContain("The automatic checks failed:");
    for (const id of [IS, TOPIC, OBJECT]) expect(t.calls[1]!.prompt).toContain(`- ${POINTS[id]!.form}`);
    expect(contextOf((await t.request()).reason)?.plan?.length).toEqual({ min: 200, max: 500 });
    expect(t.calls[1]!.prompt).toContain("- batch-item: The batch grammar point point 1 does not appear. Use it.");
    expect(t.calls[1]!.prompt).toContain("ゆきはパンを食べる。\\nたろうは");
    expect(await t.lines()).toEqual(["ゆきはパンを食べる。", "たろうはみずを飲む。"]);
    expect(await t.auth.rows("readingPassage")).toHaveLength(1);
    expect(await t.texts.batchTexts(learnerId)).toHaveLength(1);
    expect(await t.auth.rows("generationRun", { requestId: first.id })).toHaveLength(2);
    expect(await t.request()).toMatchObject({ status: "in review", attempts: 1 });
    expect(t.jobs.pending()).toEqual(["content.review", "content.review"]);
  });

  it("allows at most the configured number of retries after check failures", async () => {
    const t = setup({ retries: 1 });
    await t.pick();

    expect(await t.failed()).toBe("open");
    await t.returned("length: 5 characters; aim for 200–500.");
    expect(t.calls).toHaveLength(2);

    expect(await t.failed()).toBe("open");
    await t.returned("length: 5 characters; aim for 200–500.");
    expect(t.calls).toHaveLength(2);
    expect(await t.request()).toMatchObject({ status: "failed", attempts: 3 });
    expect(await t.auth.queue({ reason: "generation failed" })).toHaveLength(1);
  });

  it("rewrites the existing text once with the reviewer's problems", async () => {
    const t = setup();
    await t.pick();
    t.answers.push({ title: "かいもの", text: "ゆきはパンを食べた。たろうは「いいですね。」と言った。" });
    await t.returned("食べる。: wrong tense\nたろうは: unclear", "review");

    expect(t.calls).toHaveLength(2);
    expect(t.calls[1]!.role).toBe("generator");
    expect(t.calls[1]!.prompt).toContain("A reviewer found these problems:");
    expect(t.calls[1]!.prompt).toContain("- 食べる。: wrong tense");
    expect(t.calls[1]!.prompt).toContain("- たろうは: unclear");
    expect(t.calls[1]!.prompt).toContain("Rewrite the text to fix this.");
    expect(await t.lines()).toEqual(["ゆきはパンを食べた。", "たろうは「いいですね。」と言った。"]);
    expect(t.jobs.pending()).toEqual(["content.review", "content.review"]);
    expect(contextOf((await t.request()).reason)?.fixed).toBe(true);
  });

  it("makes no second fix for the same text", async () => {
    const t = setup();
    await t.pick();
    await t.returned("a: wrong", "review");
    expect(t.calls).toHaveLength(2);

    await t.returned("b: wrong again", "review");
    expect(t.calls).toHaveLength(2);
    expect(await t.lines()).toEqual(["ゆきはパンを食べる。", "たろうは「いいですね。」と言った。"]);
  });

  it("keeps a first attempt going when the request has used attempts but there is no feedback", async () => {
    const t = setup({ retries: 0 });
    const request = await t.auth.requestGeneration({
      targetId: randomUUID(),
      kind: "batch-text",
      reason: `batch-text ${JSON.stringify({ learnerId, level: "N5", itemIds: [IS, TOPIC] })}`,
    });
    await t.auth.failAttempt(request.id);
    await t.pick([IS]);
    await t.jobs.enqueue(ContentGenerate, { requestId: request.id });
    await t.jobs.drain();
    expect(t.calls.some((c) => c.prompt.includes("Every Grammar Point must serve the story"))).toBe(true);
  });

  it("marks no fix when review feedback arrives before any text exists, or when check feedback arrives", async () => {
    const t = setup();
    const request = await t.auth.requestGeneration({
      targetId: randomUUID(),
      kind: "batch-text",
      reason: `batch-text ${JSON.stringify({ learnerId, level: "N5", itemIds: [IS, TOPIC] })}`,
    });
    await t.pick([OBJECT]);
    await t.jobs.enqueue(ContentGenerate, { requestId: request.id, feedback: "a: wrong", feedbackSource: "review" });
    await t.jobs.drain();
    const [after] = await t.auth.rows("generationRequest", { id: request.id });
    expect(contextOf(after!.reason)?.fixed).toBeUndefined();
    expect(t.calls.at(-1)!.prompt).toContain("Two named characters");
  });

  it("does not count a fix against the check retries", async () => {
    const t = setup({ retries: 0 });
    await t.pick();
    await t.returned("a: wrong", "review");
    expect(t.calls).toHaveLength(2);
  });

  it("does nothing when the same batch is requested again", async () => {
    const t = setup();
    await t.pick();
    await t.pick([TOPIC, OBJECT, IS]);
    expect(t.calls).toHaveLength(1);
    expect(await t.auth.rows("generationRequest", { kind: "batch-text" })).toHaveLength(1);
    expect(await t.texts.batchTexts(learnerId)).toHaveLength(1);
  });

  it("rotates the Genre across a Learner's texts", async () => {
    const t = setup();
    await t.pick([IS, TOPIC]);
    await t.pick([OBJECT, TOPIC]);
    const genre = (prompt: string) => prompt.split("\n")[0];
    expect(genre(t.calls[0]!.prompt)).not.toBe(genre(t.calls[1]!.prompt));
    expect((await t.texts.batchTexts(learnerId)).map((x) => x.episode)).toEqual([1, 2]);
  });

  it("pauses without a call when the Learner-triggered pool is spent", async () => {
    const t = setup({ dailyTokenBudget: 100_000 });
    const spent = await t.auth.requestGeneration({ targetId: randomUUID(), kind: "batch-text", reason: "earlier" });
    await t.auth.recordGenerationRun({ requestId: spent.id, model: "m", promptTemplateVersion: "v", inputs: [], tokens: 50_000, cost: 1 });
    await t.pick();
    expect(t.calls).toEqual([]);
    expect(await t.texts.batchTexts(learnerId)).toEqual([]);
  });

  it("fails the request after three attempts when a Grammar Point has no prompt pool", async () => {
    const t = setup();
    await t.pick([t.grammarId as StudyItemId]);
    expect(t.calls).toEqual([]);
    expect(await t.request()).toMatchObject({ status: "failed", attempts: 3 });
    expect(await t.auth.queue({ reason: "generation failed" })).toHaveLength(1);
    expect(await t.texts.batchTexts(learnerId)).toEqual([]);
  });

  it("fails the request after three attempts when the batch's items are gone", async () => {
    const t = setup();
    await t.pick([randomUUID() as StudyItemId]);
    expect(t.calls).toEqual([]);
    expect(await t.request()).toMatchObject({ status: "failed", attempts: 3 });
  });

  const placeLine = (prompt: string) => prompt.split("\n").find((line) => line.startsWith("Place: "));
  const old = (passageId: string) => ({
    kind: "batch" as const, learnerId, passageId, at: "2026-11-05T09:00:00Z", level: "N5" as const,
    episode: 1, studyItemIds: [IS, TOPIC, OBJECT], episodeSummary: "", cast: [], passageType: "story",
  });

  it("saves the picked story, whose parts are in the prompt", async () => {
    const t = setup();
    await t.pick();
    const { story, passageType } = await t.own();
    const world = PARTS.worlds.find((w) => w.id === story!.worldId)!;
    expect(world.level).toBe("N5");
    expect(world.genres).toContain(passageType);
    expect(t.calls[0]!.prompt).toContain(`World: ${story!.worldDescription}.`);
    expect(placeLine(t.calls[0]!.prompt)).toBe(`Place: ${world.places.find((p) => p.id === story!.placeId)!.description}.`);
  });

  it.each(["checks", "review"] as const)("keeps the same story in a rewrite after %s feedback, also when later texts exist", async (source) => {
    const t = setup();
    await t.pick();
    const { story, passageId } = await t.own();
    const first = await t.request();
    await t.pick([IS, TOPIC]);
    if (source === "checks") await t.auth.failAttempt(first.id);
    await t.jobs.enqueue(ContentGenerate, { requestId: first.id, feedback: "a: wrong", feedbackSource: source });
    await t.jobs.drain();

    expect(t.calls).toHaveLength(3);
    for (const line of keepLines(story!)) expect(t.calls[2]!.prompt).toContain(line);
    expect((await t.texts.batchTexts(learnerId)).find((x) => x.passageId === passageId)!.story).toEqual(story);
  });

  it("tells the stored story again when a paused text is written afresh", async () => {
    const t = setup();
    await t.pick();
    const first = await t.request();
    await t.pick([IS, TOPIC]);
    await t.pick([TOPIC, OBJECT]);
    await t.auth.failAttempt(first.id);
    await t.jobs.enqueue(ContentGenerate, { requestId: first.id });
    await t.jobs.drain();

    const lines = (prompt: string) => prompt.split("\n").filter((line) => /^(World|Place|Plot|Mood|An important thing in it|Ending): /.test(line));
    expect(t.calls).toHaveLength(4);
    expect(lines(t.calls[3]!.prompt)).toEqual(lines(t.calls[0]!.prompt));
  });

  it("brings back at most two Grammar Points met earlier", async () => {
    const t = setup();
    for (const studyItemId of MORE) await t.progress.record({ learnerId, studyItemId, kind: "learn", passed: true, at: new Date("2026-11-01T09:00:00Z") });
    await t.pick();
    const [, block = ""] = t.calls[0]!.prompt.split("the learner has met before:\n");
    expect(block.split("\n\n")[0]!.split("\n")).toHaveLength(2);
  });

  it("lets the World drive some fiction plots and leaves it in the background of others", async () => {
    const t = setup();
    for (let round = 0; round < 6; round++) for (const id of [IS, TOPIC, OBJECT, ...MORE]) await t.pick([id, ...MORE.filter((other) => other !== id).slice(0, round % MORE.length)]);
    const fiction = t.calls.filter((call) => !call.prompt.includes("World: everyday life as it really is."));
    const driven = fiction.filter((call) => call.prompt.includes("must happen because of this World"));
    expect(driven.length).toBeGreaterThan(0);
    expect(driven.length).toBeLessThan(fiction.length);
    expect(t.calls.filter((call) => call.prompt.includes("must happen because of this World"))).toEqual(driven);
  });

  it("gives two texts in a row another Place and Plot Shape, and no Genre twice in a row", async () => {
    const t = setup();
    for (const id of [IS, TOPIC, OBJECT, ...MORE]) await t.pick([id]);
    const told = await t.texts.batchTexts(learnerId);
    expect(told).toHaveLength(3 + MORE.length);
    for (const [i, text] of told.entries()) {
      if (i === 0) continue;
      expect(text.story!.placeId).not.toBe(told[i - 1]!.story!.placeId);
      expect(text.story!.shapeId).not.toBe(told[i - 1]!.story!.shapeId);
      expect(text.passageType).not.toBe(told[i - 1]!.passageType);
    }
  });

  const beforeStories = async () => {
    const t = setup();
    const targetId = randomUUID();
    const request = await t.auth.requestGeneration({ targetId, kind: "batch-text", reason: `batch-text ${JSON.stringify({ learnerId, level: "N5", itemIds: [IS, TOPIC, OBJECT] })}` });
    await t.jobs.work(t.generation.handlers);
    return { t, targetId, request };
  };

  it("still rewrites a text whose record has no story", async () => {
    const { t, targetId, request } = await beforeStories();
    await t.jobs.enqueue(ContentGenerate, { requestId: request.id });
    await t.jobs.drain();
    const texts = createFakeTexts();
    await texts.record(old(targetId));
    t.texts.batchTexts = texts.batchTexts;
    await t.returned("a: wrong", "review");

    expect(t.calls).toHaveLength(2);
    expect(t.calls[1]!.prompt).toContain("Rewrite the text to fix this.");
    expect(t.calls[1]!.prompt).not.toMatch(/same World|undefined/);
    expect(await t.texts.batchTexts(learnerId)).toHaveLength(1);
  });

  it("writes a text whose record has no story afresh as everyday life, which is how it is reviewed", async () => {
    for (let n = 0; n < 8; n++) {
      const { t, targetId, request } = await beforeStories();
      await t.texts.record(old(targetId));
      await t.jobs.enqueue(ContentGenerate, { requestId: request.id });
      await t.jobs.drain();
      expect(t.calls[0]!.prompt).toContain("World: everyday life");
    }
  });
});
