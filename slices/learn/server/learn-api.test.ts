import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, emptyGraph, n5Fixture, type Graph, type Token } from "@ibbun/content-graph/testing";
import type { DictionaryWord } from "@ibbun/content-graph";
import { BatchTextGenerate } from "@ibbun/content-graph/jobs";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeLearners } from "@ibbun/learner/testing";
import { createFakeLearningPath } from "@ibbun/learning-path/testing";
import { createFakeLearnBatches, createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { StudyItemId, type LearnerId } from "@ibbun/shared";
import { Batch, BatchTextStatus, BATCH_TEXT_LIMIT_24H, CompleteResponse, State, type CompleteRequest, type QuizPrompt } from "../contract.ts";
import { parsed } from "./parsed.ts";
import { createLearnApi } from "./learn-api.ts";

import { lookupView } from "./reading.ts";

const NOW = new Date("2026-11-06T09:00:00.000Z");
const DAY_MS = 86_400_000;

const setup = async (mutate: (graph: ReturnType<typeof n5Fixture>["graph"]) => void = () => undefined, { guest = false } = {}) => {
  const fixture = n5Fixture();
  mutate(fixture.graph);
  const sessions = createFakeSessionResolver();
  const learners = createFakeLearners();
  const progress = createFakeProgress();
  const contentGraph = createFakeContentGraph(fixture.graph);
  const learningPath = createFakeLearningPath({ contentGraph, progress });
  const learner = await learners.add({ email: "a@example.com", guest });
  const headers = sessions.signIn({ learnerId: learner.id, role: "learner" });
  const jobs = createFakeJobs();
  const texts = createFakeTexts();
  const learnBatches = createFakeLearnBatches();
  const api = createLearnApi({ sessions, learners, progress, contentGraph, learningPath, jobs, texts, learnBatches, now: () => NOW });
  const send = (method: string, path: string, body?: unknown, as: Headers = headers) =>
    api.request(path, {
      method,
      headers: new Headers([...as, ["content-type", "application/json"]]),
      body: body === undefined || method === "GET" ? undefined : JSON.stringify(body),
    });
  const get = (path: string, as: Headers = headers) => api.request(path, { headers: as });
  const batch = async () => parsed(Batch, await (await get("/batch")).json());
  const state = async () => parsed(State, await (await get("/state")).json());
  const prefer = (change: object) => learners.changePreferences(learner.id, change);
  return { fixture, api, headers, learner: learner.id as LearnerId, learningPath, progress, jobs, texts, learnBatches, send, get, batch, state, prefer };
};

const answerFor = (facet: QuizPrompt["facets"][number]) => {
  const accepted = facet.answerData.accepted[0]!;
  return accepted.reading ?? accepted.written;
};

const correct = (prompt: QuizPrompt): CompleteRequest["answers"][number] => ({
  studyItemId: prompt.studyItemId,
  exampleId: prompt.exampleId,
  facets: prompt.facets.map((f) => ({ facet: f.facet, input: answerFor(f), attempts: [] })),
});

describe("the learn API", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    t = await setup();
  });

  it("draws the batch from one level when the door was opened for it, and from the Active Levels otherwise", async () => {
    const levelled = await setup((graph) => {
      const moved = graph.studyItem.find((i) => i.type === "grammar_point")!.id;
      for (const c of graph.levelCandidate) if (c.studyItemId === moved) c.level = "N3";
    });
    const idsOf = async (path: string) => parsed(Batch, await (await levelled.get(path)).json()).items.map((i) => i.lesson.studyItemId);
    const n3 = await idsOf("/batch?level=N3");
    expect(n3).toHaveLength(1);
    expect(await idsOf("/batch")).not.toContain(n3[0]);
    expect(await idsOf("/batch?level=N2")).toEqual([]);
    expect((await levelled.get("/batch?level=everything")).status).toBe(400);
  });

  it("refuses a request with no session", async () => {
    for (const [method, path] of [["GET", "/state"], ["PUT", "/levels"], ["GET", "/batch"], ["POST", "/skip"], ["POST", "/complete"]] as const) {
      expect((await t.send(method, path, {}, new Headers())).status, path).toBe(401);
    }
  });

  describe("the Active Levels", () => {
    it("start as N5, with the Learner's batch size and no daily limit", async () => {
      expect(await t.state()).toEqual({ activeLevels: ["N5"], batchSize: 5, nextText: { done: 0, every: 3 }, stories: "on", doneForToday: false });
    });

    it("are replaced, in level order", async () => {
      const response = await t.send("PUT", "/levels", { levels: ["N3", "N4"] });
      expect(parsed(State, await response.json()).activeLevels).toEqual(["N4", "N3"]);
      expect(await t.learningPath.activeLevels(t.learner)).toEqual(["N4", "N3"]);
    });

    it("refuse a level that does not exist, the old Track shape, and a malformed body", async () => {
      expect((await t.send("PUT", "/levels", { levels: ["N9"] })).status).toBe(400);
      expect((await t.send("PUT", "/levels", { tracks: [{ level: "N5", type: "kanji" }] })).status).toBe(400);
      expect((await t.send("PUT", "/levels", "not json")).status).toBe(400);
    });
  });

  describe("a batch", () => {
    it("comes from learning-path next(), with pulled-in dependencies on top of the batch size", async () => {
      await t.prefer({ batchSize: 3 });
      const { items } = await t.batch();
      const next = await t.learningPath.next(t.learner, 3);
      expect(next.length).toBeGreaterThanOrEqual(3);
      expect(items.map((i) => i.lesson.studyItemId)).toEqual(next);
    });

    it("is followed by a full batch however many were learned today", async () => {
      await t.prefer({ batchSize: 2 });
      for (const _ of [1, 2, 3]) {
        const { items } = await t.batch();
        expect(items.map((i) => i.lesson.studyItemId)).toEqual(await t.learningPath.next(t.learner, 2));
        expect(items.length).toBeGreaterThanOrEqual(2);
        await t.send("POST", "/complete", { answers: items.map((i) => correct(i.prompt)) });
      }
      expect(await t.batch()).not.toHaveProperty("remaining");
    });

    it("never goes past the new cards the Learner chose for a day, and says when they are done", async () => {
      await t.prefer({ batchSize: 2, newPerDay: 3 });
      const sizes: number[] = [];
      for (const _ of [1, 2]) {
        const { items } = await t.batch();
        sizes.push(items.length);
        expect((await t.state()).doneForToday).toBe(false);
        await t.send("POST", "/complete", { answers: items.map((i) => correct(i.prompt)) });
      }
      expect(sizes).toEqual([2, 1]);
      expect((await t.batch()).items).toEqual([]);
      expect(parsed(Batch, await (await t.get("/batch?level=N5")).json()).items).toEqual([]);
      expect((await t.state()).doneForToday).toBe(true);
    });

    it("keeps Learn now open when the day's new cards are done", async () => {
      await t.prefer({ batchSize: 2, newPerDay: 1 });
      const [next] = await t.learningPath.next(t.learner, 1);
      const { items } = await t.batch();
      await t.send("POST", "/complete", { answers: items.map((i) => correct(i.prompt)) });
      const [later] = await t.learningPath.next(t.learner, 1);
      expect(later).not.toBe(next);
      expect(parsed(Batch, await (await t.get(`/now/${later}`)).json()).items).toHaveLength(1);
    });

    it("teaches Grammar Points only, each in the one lesson layout with an Example", async () => {
      await t.prefer({ batchSize: 20 });
      const { items } = await t.batch();
      const grammar = new Set(t.fixture.graph.studyItem.filter((i) => i.type === "grammar_point").map((i) => i.id));
      expect(items.length).toBeGreaterThan(0);
      for (const { lesson, prompt } of items) {
        expect(grammar.has(lesson.studyItemId)).toBe(true);
        expect(Object.keys(lesson).sort()).toEqual(["casualForms", "examples", "formation", "japaneseExplanation", "meaning", "notes", "pattern", "studyItemId", "title"]);
        expect(lesson.examples[0]).toEqual({ ...prompt.sentence, translationEn: prompt.translationEn });
        expect(prompt.japaneseExplanation).toBe(lesson.japaneseExplanation);
      }
    });

    it("quizzes each Grammar Point as a cloze", async () => {
      await t.prefer({ batchSize: 20 });
      for (const { prompt } of (await t.batch()).items) expect(prompt.facets.map((f) => f.facet)).toEqual(["cloze"]);
    });

    it("leaves out Study Items that were learned or skipped", async () => {
      await t.prefer({ batchSize: 2 });
      const [one, two] = (await t.batch()).items;
      await t.send("POST", "/skip", { studyItemId: one!.lesson.studyItemId });
      await t.send("POST", "/complete", { answers: [correct(two!.prompt)] });
      const ids = (await t.batch()).items.map((i) => i.lesson.studyItemId);
      expect(ids).not.toContain(one!.lesson.studyItemId);
      expect(ids).not.toContain(two!.lesson.studyItemId);
    });

    it("sends the Learner's preferences", async () => {
      await t.prefer({ convertRomaji: false, explanations: "both" });
      expect((await t.batch()).preferences).toEqual({ convertRomaji: false, explanations: "both" });
    });

    it("leaves out a Study Item with no approved Example", async () => {
      let bareId: StudyItemId | undefined;
      const bare = await setup((graph) => {
        bareId = parsed(StudyItemId, graph.studyItem.find((s) => s.type === "grammar_point")!.id);
        graph.example = graph.example.filter((e) => e.studyItemId !== bareId);
      });
      await bare.prefer({ batchSize: 20 });
      expect((await bare.batch()).items.map((i) => i.lesson.studyItemId)).not.toContain(bareId);
    });
  });

  describe("passing the quiz", () => {
    const quiz = async () => {
      await t.prefer({ batchSize: 3 });
      return (await t.batch()).items.map((i) => i.prompt);
    };

    it("re-grades every answer and records a learn Review with its Example, facets and tries", async () => {
      const prompts = await quiz();
      const answers = prompts.map(correct);
      answers[0]!.facets[0]!.attempts = ["ちがう"];
      answers[0]!.timeToAnswerMs = 3100;
      const response = await t.send("POST", "/complete", { answers });
      expect(await response.json()).toEqual({ recorded: prompts.length, story: { status: "counting" } });
      const [review] = await t.progress.log(t.learner, prompts[0]!.studyItemId);
      expect(review).toMatchObject({
        kind: "learn",
        passed: true,
        at: NOW.toISOString(),
        exampleId: prompts[0]!.exampleId,
        timeToAnswerMs: 3100,
        attempts: [{ facet: prompts[0]!.facets[0]!.facet, input: "ちがう" }],
      });
      expect(review!.facets[0]).toMatchObject({ outcome: "pass", rawInput: answerFor(prompts[0]!.facets[0]!) });
      expect(review!.facets[0]!.matchedAnswerId).toBeDefined();
    });

    it("takes a card as the answer, and records what was taken and that it was tapped", async () => {
      const [prompt, typed] = await quiz();
      const tapped = { studyItemId: prompt!.studyItemId, exampleId: prompt!.exampleId, taken: prompt!.studyItemId, facets: [{ facet: "cloze", input: "", attempts: ["ながら"] }] };
      expect(await (await t.send("POST", "/complete", { answers: [tapped, correct(typed!)] })).json()).toEqual({ recorded: 2, story: { status: "counting" } });
      const [review] = await t.progress.log(t.learner, prompt!.studyItemId);
      const { pattern } = prompt!.cards.find((c) => c.studyItemId === prompt!.studyItemId)!;
      expect(review).toMatchObject({ kind: "learn", passed: true, answeredBy: "tap", attempts: [{ facet: "cloze", input: "ながら" }] });
      expect(review!.facets).toEqual([{ facet: "cloze", outcome: "pass", rawInput: pattern, normalisedInput: pattern }]);
      expect((await t.progress.log(t.learner, typed!.studyItemId))[0]).toMatchObject({ answeredBy: "type" });
    });

    it("refuses the wrong card and records nothing", async () => {
      const [prompt] = await quiz();
      const other = prompt!.cards.find((c) => c.studyItemId !== prompt!.studyItemId)!;
      const answer = { studyItemId: prompt!.studyItemId, exampleId: prompt!.exampleId, taken: other.studyItemId, facets: [{ facet: "cloze", input: "", attempts: [] }] };
      expect((await t.send("POST", "/complete", { answers: [answer] })).status).toBe(422);
      expect(await t.progress.log(t.learner)).toEqual([]);
    });

    it("puts the items into Reviews: introduced, learning and due later", async () => {
      const prompts = await quiz();
      await t.send("POST", "/complete", { answers: prompts.map(correct) });
      for (const p of prompts) {
        expect(await t.progress.item(t.learner, p.studyItemId)).toMatchObject({ introduced: true, mastery: "learning", known: false });
      }
      const later = new Date(NOW.getTime() + 7 * DAY_MS);
      expect((await t.progress.due(t.learner, later)).sort()).toEqual(prompts.map((p) => p.studyItemId).sort());
    });

    it("refuses a forged pass and records nothing, not even for the answers that are right", async () => {
      const answers = (await quiz()).map(correct);
      answers[2]!.facets[0]!.input = "ちがう";
      expect((await t.send("POST", "/complete", { answers })).status).toBe(422);
      expect(await t.progress.log(t.learner)).toEqual([]);
    });

    it("refuses an input that is not an answer", async () => {
      const answers = (await quiz()).map(correct);
      answers[0]!.facets[0]!.input = "";
      expect((await t.send("POST", "/complete", { answers })).status).toBe(400);
    });

    it("refuses an Example that is not the Study Item's, and a malformed body", async () => {
      const [prompt] = await quiz();
      expect((await t.send("POST", "/complete", { answers: [{ ...correct(prompt!), exampleId: "nope" }] })).status).toBe(404);
      expect((await t.send("POST", "/complete", { answers: [] })).status).toBe(400);
      expect((await t.send("POST", "/complete", "not json")).status).toBe(400);
    });
  });

  describe("I know this", () => {
    const first = async () => (await t.batch()).items[0]!.lesson.studyItemId;

    it("records a manual Review from Learn, which makes the item Known and introduced", async () => {
      const id = await first();
      expect((await t.send("POST", "/skip", { studyItemId: id })).status).toBe(200);
      expect((await t.progress.log(t.learner, id)).at(-1)).toMatchObject({ kind: "manual", passed: true, source: "learn-skip", at: NOW.toISOString() });
      expect(await t.progress.item(t.learner, id)).toMatchObject({ known: true, introduced: true });
    });

    it("refuses a Study Item that does not exist, and a malformed body", async () => {
      const missing = parsed(StudyItemId, "00000000-0000-4000-8000-000000000999");
      expect((await t.send("POST", "/skip", { studyItemId: missing })).status).toBe(404);
      expect((await t.send("POST", "/skip", { studyItemId: "nope" })).status).toBe(400);
    });

    it("refuses a Word, which Learn does not teach", async () => {
      const other = parsed(StudyItemId, t.fixture.graph.word[0]!.id);
      expect((await t.send("POST", "/skip", { studyItemId: other })).status).toBe(404);
      expect(await t.progress.log(t.learner, other)).toEqual([]);
    });
  });
});

describe("the Batch Text cadence", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    t = await setup((graph) => {
      const life = { approval: "approved" as const, retired: false, provenanceId: graph.studyItem[0]!.provenanceId };
      for (const id of [0, 100, 200, 300].flatMap((from) => points(from, 5))) {
        graph.studyItem.push({ id, type: "grammar_point", ...life });
        graph.grammarPoint.push({ studyItemId: id, title: `〜${id}`, forms: [], formation: [], register: "neutral", meaning: "", notes: null, matcherRule: null });
      }
    });
    await t.prefer({ batchSize: 3 });
  });
  afterEach(() => void vi.restoreAllMocks());

  const points = (from: number, size: number) =>
    Array.from({ length: size }, (_, i) => parsed(StudyItemId, `00000000-0000-4000-9000-${String(from + i).padStart(12, "0")}`));
  const waiting = async (...sizes: number[]) => {
    for (const [i, size] of sizes.entries())
      await t.learnBatches.complete({ learnerId: t.learner, studyItemIds: points(i * 100, size), at: new Date(NOW.getTime() - DAY_MS + i).toISOString() });
  };
  const complete = async (answers: CompleteRequest["answers"]) => parsed(CompleteResponse, await (await t.send("POST", "/complete", { answers })).json()).story;
  const learn = async (known = 0) => {
    const { items } = await t.batch();
    for (const item of items.slice(0, known)) await t.send("POST", "/skip", { studyItemId: item.lesson.studyItemId });
    const answers = items.slice(known).map((i) => correct(i.prompt));
    return { ids: answers.map((a) => a.studyItemId).sort(), answers, story: await complete(answers) };
  };
  const queued = async () => {
    const seen: { level: string; itemIds: string[] }[] = [];
    await t.jobs.work([{ contract: BatchTextGenerate, handle: async (payload) => void seen.push(parsed(BatchTextGenerate.payload, payload)) }]);
    await t.jobs.drain();
    return seen;
  };
  const recordTexts = async (count: number, at = NOW) => {
    for (let i = 0; i < count; i++)
      await t.texts.record({ kind: "batch", learnerId: t.learner, passageId: "00000000-0000-4000-8000-000000000100", at: at.toISOString(), level: "N5", episode: i + 1, studyItemIds: points(900 + i, 1), episodeSummary: "", cast: [] });
  };

  it("counts up to the 3rd batch, then asks for one text per set of the points of all three", async () => {
    const first = await learn();
    expect(first.story).toEqual({ status: "counting" });
    expect((await t.state()).nextText).toEqual({ done: 1, every: 3 });
    const second = await learn();
    expect(second.story).toEqual({ status: "counting" });
    expect((await t.state()).nextText).toEqual({ done: 2, every: 3 });
    expect(t.jobs.pending()).toEqual([]);

    const third = await learn();
    const all = [...first.ids, ...second.ids, ...third.ids];
    const sets = (await queued()).map((job) => job.itemIds);
    expect(sets.flat()).toEqual(all);
    expect(sets.every((set) => set.length <= 5)).toBe(true);
    expect(third.story).toMatchObject({ status: "writing", cards: sets[0]!.map((studyItemId) => ({ studyItemId, meaning: expect.any(String), formation: expect.any(Array) })) });
    expect((await t.state()).nextText).toEqual({ done: 0, every: 3 });
  });

  it("waits for the 5th batch when the Learner chose 5", async () => {
    await t.prefer({ batchTextEvery: 5 });
    await waiting(4, 4, 4);
    expect((await learn()).story).toEqual({ status: "counting" });
    expect((await t.state()).nextText).toEqual({ done: 4, every: 5 });
    expect((await learn()).story.status).toBe("writing");
  });

  it("asks for a text on the next batch when the Learner is already past a lowered number", async () => {
    await t.prefer({ batchTextEvery: 5 });
    await waiting(1, 1, 1, 1);
    await t.prefer({ batchTextEvery: 3 });
    expect((await t.state()).nextText).toEqual({ done: 4, every: 3 });
    const { story } = await learn();
    expect(story.status).toBe("writing");
    expect((await queued()).flatMap((job) => job.itemIds)).toHaveLength(7);
  });

  it("leaves out the points marked as Known", async () => {
    await waiting(1, 1);
    const { ids } = await learn(1);
    expect((await queued()).flatMap((job) => job.itemIds)).toEqual([...points(0, 1), ...points(100, 1), ...ids]);
    expect(ids).toHaveLength(2);
  });

  it("does not count a quiz that failed, or one sent twice", async () => {
    const { items } = await t.batch();
    const wrong = { ...correct(items[0]!.prompt), facets: [{ facet: "cloze", input: "zzz", attempts: [] }] };
    expect((await t.send("POST", "/complete", { answers: [wrong] })).status).toBe(422);
    expect((await t.state()).nextText.done).toBe(0);
    const { answers } = await learn();
    await complete(answers);
    expect((await t.state()).nextText.done).toBe(1);
  });

  it("leaves out points retired since their batch, and asks for nothing when none is left", async () => {
    await t.learnBatches.complete({ learnerId: t.learner, studyItemIds: [...points(0, 2), ...points(700, 2)], at: new Date(NOW.getTime() - DAY_MS).toISOString() });
    await waiting(2);
    const { ids, story } = await learn();
    expect(story).toMatchObject({ status: "writing" });
    expect((await queued()).flatMap((job) => job.itemIds)).toEqual([...points(0, 2), ...ids]);
  });

  it("gives each text the level of its own hardest point", async () => {
    await t.prefer({ batchSize: 5 });
    await waiting(5, 5);
    await learn();
    expect((await queued()).map((job) => job.level)).toEqual(["unlevelled", "unlevelled", "N5"]);
  });

  it("asks for only as many texts as the 24 h limit leaves", async () => {
    await recordTexts(BATCH_TEXT_LIMIT_24H - 1);
    await waiting(5, 5);
    expect((await learn()).story.status).toBe("writing");
    expect((await queued()).map((job) => job.itemIds)).toEqual([points(0, 5)]);
  });

  it("says so when the limit leaves no text, and starts counting again", async () => {
    await recordTexts(BATCH_TEXT_LIMIT_24H + 1);
    await waiting(5, 5);
    expect((await learn()).story).toEqual({ status: "limit" });
    expect(t.jobs.pending()).toEqual([]);
    expect((await t.state()).nextText.done).toBe(0);
  });

  it("counts only the texts of the last 24 h", async () => {
    await recordTexts(BATCH_TEXT_LIMIT_24H, new Date(NOW.getTime() - DAY_MS));
    await waiting(5, 5);
    expect((await learn()).story.status).toBe("writing");
  });

  it("keeps the batches waiting when the queue is down, so the next batch asks again", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(t.jobs, "enqueue").mockRejectedValueOnce(new Error("no queue"));
    await waiting(1, 1);
    const response = await learn();
    expect(response.story).toEqual({ status: "counting" });
    expect(log).toHaveBeenCalledOnce();
    expect((await t.state()).nextText.done).toBe(3);
    expect((await learn()).story.status).toBe("writing");
  });

  describe("starting a lesson", () => {
    const start = async (body: unknown = {}) => t.send("POST", "/start", body);

    it("asks for the story of the batch that will earn one, and does not ask again when it is learned", async () => {
      await waiting(2, 2);
      expect((await start()).status).toBe(200);
      const early = await queued();
      expect(early).toHaveLength(2);
      expect((await t.state()).nextText.done).toBe(2);
      for (const [i, { itemIds }] of early.entries())
        await t.texts.record({ kind: "batch", learnerId: t.learner, passageId: `00000000-0000-4000-8000-00000000010${i}`, at: NOW.toISOString(), level: "N5", episode: i + 1, studyItemIds: itemIds.map((id) => parsed(StudyItemId, id)), episodeSummary: "", cast: [] });

      expect((await learn()).story).toMatchObject({ status: "writing", cards: early[0]!.itemIds.map((studyItemId) => ({ studyItemId })) });
      expect(await queued()).toEqual([]);
      expect((await t.state()).nextText.done).toBe(0);
    });

    it("asks for the same stories whatever order the cards were answered in", async () => {
      await waiting(2, 2);
      await start();
      const early = await queued();
      const { items } = await t.batch();
      await complete(items.map((i) => correct(i.prompt)).reverse());
      expect(await queued()).toEqual(early);
    });

    it("still hands over a story started early when it was the last one the 24 h limit allows", async () => {
      await recordTexts(BATCH_TEXT_LIMIT_24H - 1);
      await waiting(1, 1);
      await start();
      const [early] = await queued();
      await t.texts.record({ kind: "batch", learnerId: t.learner, passageId: "00000000-0000-4000-8000-000000000101", at: NOW.toISOString(), level: "N5", episode: 9, studyItemIds: early!.itemIds.map((id) => parsed(StudyItemId, id)), episodeSummary: "", cast: [] });
      await start();
      expect(await queued()).toEqual([]);
      expect((await learn()).story.status).toBe("writing");
    });

    it("asks for nothing when the batch earns no story yet, or the limit is reached", async () => {
      await waiting(1);
      await start();
      expect(t.jobs.pending()).toEqual([]);
      await waiting(1, 1);
      await recordTexts(BATCH_TEXT_LIMIT_24H);
      await start();
      expect(t.jobs.pending()).toEqual([]);
    });

    it("starts the lesson even when the queue is down", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(t.jobs, "enqueue").mockRejectedValue(new Error("no queue"));
      await waiting(1, 1);
      expect((await start()).status).toBe(200);
      expect(log).toHaveBeenCalledOnce();
    });

    it("refuses a body that is not a start", async () => {
      expect((await start({ ids: [] })).status).toBe(400);
      expect((await start({ level: "N9" })).status).toBe(400);
    });
  });

  describe("on the showcase", () => {
    afterEach(() => vi.unstubAllEnvs());
    const showcase = async (stories: string | undefined, guest: boolean) => {
      vi.stubEnv("SHOWCASE", "1");
      vi.stubEnv("SHOWCASE_STORIES", stories);
      t = await setup(undefined, { guest });
      await waiting(1, 1);
      await t.send("POST", "/start", {});
      if (!(guest === false && stories === "1")) expect(t.jobs.pending()).toEqual([]);
      else await queued();
      return { stories: (await t.state()).stories, story: (await learn()).story.status, waiting: (await t.state()).nextText.done, asked: t.jobs.pending().length };
    };

    it("writes for somebody with an account once stories are switched on", async () => {
      expect(await showcase("1", false)).toEqual({ stories: "on", story: "writing", waiting: 0, asked: 1 });
    });

    it("never asks for a guest's story", async () => {
      expect(await showcase("1", true)).toEqual({ stories: "account", story: "counting", waiting: 2, asked: 0 });
    });

    it.each([undefined, "0"])("asks for nothing while SHOWCASE_STORIES is %j", async (flag) => {
      for (const guest of [false, true]) expect(await showcase(flag, guest)).toEqual({ stories: "off", story: "counting", waiting: 2, asked: 0 });
    });
  });
});

const ID = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const PASSAGE = ID(100);
const TABERU = ID(10);
const MIRU = ID(11);
const NOMU = ID(12);
const [TE, KARA, NODE] = [ID(13), ID(14), ID(15)];
const TEXT_NOW = new Date("2026-03-01T10:00:00Z");
const life = { approval: "approved" as const, retired: false, provenanceId: ID(1) };

const token = (surface: string, reading: string, start: number): Token => ({
  surface, reading, lemma: surface, partOfSpeech: [], conjugationForm: null, start, end: start + surface.length,
});

const buildGraph = (): Graph => {
  const graph = emptyGraph();
  graph.sentence.push({
    id: ID(2), text: "食べて見る。", translationEn: "I eat and see.",
    tokens: [token("食べて", "タベテ", 0), token("見る", "ミル", 3), token("。", "。", 5)],
    unlevelledWordCount: 0, ...life,
  });
  const word = (id: string, form: string, level: "N5" | "N3" | null, n: number) => {
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...life });
    graph.wordForm.push({ id: ID(n), wordId: id, position: 0, text: form, ...life });
    graph.wordReading.push({ id: ID(n + 1), wordId: id, position: 0, text: form, pitchAccent: null, ...life });
    graph.wordSense.push({ id: ID(n + 2), wordId: id, position: 0, partsOfSpeech: ["v1"], glosses: [`to ${form}`], ...life });
    if (level) graph.levelCandidate.push({ id: ID(n + 3), studyItemId: id, level, kind: "editorial", ...life });
  };
  word(TABERU, "食べる", "N5", 20);
  word(MIRU, "見る", "N3", 30);
  word(NOMU, "飲む", null, 40);
  const point = (id: string, level: "N5" | "N3" | null, n: number) => {
    graph.studyItem.push({ id, type: "grammar_point", ...life });
    graph.grammarPoint.push({ studyItemId: id, title: id, forms: [], formation: [], register: "neutral", meaning: "", notes: null, matcherRule: null });
    if (level) graph.levelCandidate.push({ id: ID(n), studyItemId: id, level, kind: "editorial", ...life });
  };
  point(TE, "N5", 80);
  point(KARA, "N3", 81);
  point(NODE, null, 82);
  graph.sentenceUsesWord.push(
    { id: ID(60), sentenceId: ID(2), wordId: TABERU, formId: null, readingId: null, senseId: null, spanStart: 0, spanEnd: 3, ...life },
    { id: ID(61), sentenceId: ID(2), wordId: MIRU, formId: null, readingId: null, senseId: null, spanStart: 3, spanEnd: 5, ...life },
  );
  graph.sentenceDemonstratesGrammar.push({ id: ID(62), sentenceId: ID(2), grammarPointId: TE, spanStart: 2, spanEnd: 3, ...life });
  graph.readingPassage.push({ id: PASSAGE, title: "朝ごはん", form: "prose", comprehensionQuestions: [], ...life });
  graph.passageContainsSentence.push({ id: ID(70), passageId: PASSAGE, sentenceId: ID(2), position: 0, speaker: null, ...life });
  return graph;
};

const textSetup = async () => {
  const sessions = createFakeSessionResolver();
  const learners = createFakeLearners();
  const progress = createFakeProgress();
  const texts = createFakeTexts();
  const jobs = createFakeJobs();
  const contentGraph = createFakeContentGraph(buildGraph());
  const learner = await learners.add({ email: "a@example.com" });
  const headers = sessions.signIn({ learnerId: learner.id, role: "learner" });
  const api = createLearnApi({
    sessions, learners, progress, contentGraph, jobs, texts, learnBatches: createFakeLearnBatches(),
    learningPath: createFakeLearningPath({ contentGraph, progress }),
    now: () => TEXT_NOW,
  });
  const post = (path: string, body: unknown) =>
    api.request(path, { method: "POST", headers: new Headers([...headers, ["content-type", "application/json"]]), body: JSON.stringify(body) });
  const status = async (ids: string[]) => parsed(BatchTextStatus, await (await api.request(`/batch-text?ids=${ids.join(",")}`, { headers })).json());
  const record = (studyItemIds: string[], passageId = PASSAGE, at = TEXT_NOW.toISOString()) =>
    texts.record({ kind: "batch", learnerId: learner.id, passageId, at, level: "N5", episode: 1, studyItemIds: studyItemIds.map((i) => parsed(StudyItemId, i)), episodeSummary: "", cast: ["たろう"] });
  return { learner, learners, progress, texts, jobs, post, status, record };
};

describe("the Batch Text hand-off", () => {
  let t: Awaited<ReturnType<typeof textSetup>>;
  beforeEach(async () => {
    t = await textSetup();
  });

  describe("waiting for the text", () => {
    it("says the text is being written until generation wrote it", async () => {
      expect(await t.status([TABERU])).toEqual({ status: "writing" });
    });

    it("says it is being checked while the passage is not approved", async () => {
      await t.record([TABERU], ID(999));
      expect(await t.status([TABERU])).toEqual({ status: "checking" });
    });

    it("returns the approved text, batch Words and earlier Words highlighted differently", async () => {
      const recorded = await t.record([TABERU]);
      await t.progress.record({ learnerId: t.learner.id, studyItemId: parsed(StudyItemId, MIRU), kind: "learn", passed: true, at: "2026-02-01T10:00:00Z" });
      const status = await t.status([TABERU]);
      if (status.status !== "ready") throw new Error("not ready");
      expect(status.textId).toBe(recorded.id);
      expect(status.text.title).toBe("朝ごはん");
      expect(status.text.sentences[0]!.translation).toBe("I eat and see.");
      expect(status.text.sentences[0]!.runs.map((r) => [r.text, r.highlight])).toEqual([
        ["食べて", "batch"], ["見る", "earlier"], ["。", null],
      ]);
    });

    it("marks where the story uses a card of the batch, and no other card", async () => {
      await t.record([TE]);
      const cardsOf = async (id: string) => {
        const status = await t.status([id]);
        if (status.status !== "ready") throw new Error("not ready");
        return status.text.sentences[0]!.runs.map((r) => r.card);
      };
      expect(await cardsOf(TE)).toEqual([TE, null, null]);
      await t.record([KARA]);
      expect(await cardsOf(KARA)).toEqual([null, null, null]);
    });

    it("gives furigana to New Words under the default Mixed setting", async () => {
      await t.record([TABERU]);
      const status = await t.status([TABERU]);
      if (status.status !== "ready") throw new Error("not ready");
      expect(status.text.sentences[0]!.runs[0]!.reading).toBe("たべて");
    });
  });

  describe("reading the text", () => {
    const read = (textId: unknown) => t.post("/batch-text/read", { textId });

    it("leaves a text Unread when the Learner skips it, and marks it read when they finish it", async () => {
      const text = await t.record([TABERU]);
      expect((await t.texts.unreadBatchTexts(t.learner.id)).map((x) => x.id)).toEqual([text.id]);
      expect((await read(text.id)).status).toBe(200);
      expect(await t.texts.unreadBatchTexts(t.learner.id)).toEqual([]);
      expect(await t.texts.readAt(t.learner.id, text.id)).toBe(TEXT_NOW.toISOString());
    });

    it("never writes a Review: a text is read, not reviewed", async () => {
      await read((await t.record([TABERU])).id);
      expect(await t.progress.log(t.learner.id)).toEqual([]);
    });

    it("refuses a text that is not the Learner's Batch Text, and a body that is not a text", async () => {
      expect((await read(ID(999))).status).toBe(404);
      expect((await read("nope")).status).toBe(400);
    });
  });

  describe("lookups", () => {
    it("shows the Word and logs no Review, since a Lookup is not a Review", async () => {
      const body = await (await t.post("/lookups", { wordId: TABERU })).json();
      expect(body).toEqual({ label: "食べる", reading: "食べる", meanings: ["to 食べる"] });
      expect(await t.progress.log(t.learner.id)).toEqual([]);
    });

    it("refuses what is not a Word", async () => {
      expect((await t.post("/lookups", { wordId: ID(999) })).status).toBe(404);
    });

    it("refuses a body that is not a lookup", async () => {
      expect((await t.post("/lookups", { wordId: "nope" })).status).toBe(400);
    });

    it("shows what it has of a Word with no forms, readings or glosses", () => {
      expect(lookupView({ forms: [], readings: [], senses: [] } as unknown as DictionaryWord)).toEqual({ label: "", reading: null, meanings: [] });
    });
  });
});

describe("input at the boundary", () => {
  const ID = "00000000-0000-4000-8000-000000000001";
  const OTHER = "00000000-0000-4000-8000-000000000002";
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    t = await setup();
  });

  const statusOf = async (response: Response | Promise<Response>) => (await response).status;
  const raw = (method: string, path: string, body: string, contentType = "application/json") =>
    t.api.request(path, { method, headers: new Headers([...t.headers, ["content-type", contentType]]), body });

  describe("query", () => {
    it("rejects a level that is not a JLPT level, an empty level and an unknown key", async () => {
      expect(await statusOf(t.get("/batch?level=N9"))).toBe(400);
      expect(await statusOf(t.get("/batch?level="))).toBe(400);
      expect(await statusOf(t.get("/batch?lvl=N5"))).toBe(400);
    });

    it("rejects a key given twice", async () => {
      expect(await statusOf(t.get("/batch?level=N5&level=N4"))).toBe(400);
      expect(await statusOf(t.get(`/batch-text?ids=${ID}&ids=${OTHER}`))).toBe(400);
    });

    it("rejects batch-text ids that are missing, empty, not Study Item ids, repeated or too many", async () => {
      const many = Array.from({ length: 21 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
      for (const ids of ["", `${ID},`, `${ID},nope`, `${ID},${ID}`, many.join(",")]) {
        expect(await statusOf(t.get(`/batch-text?ids=${ids}`)), ids).toBe(400);
      }
      expect(await statusOf(t.get("/batch-text"))).toBe(400);
      expect(await statusOf(t.get(`/batch-text?ids=${ID},${OTHER}`))).toBe(200);
    });

    it("rejects an unknown key on batch-text", async () => {
      expect(await statusOf(t.get(`/batch-text?ids=${ID}&extra=1`))).toBe(400);
    });
  });

  describe("path", () => {
    it("rejects a Study Item id that is not one", async () => {
      expect(await statusOf(t.get("/now/%20"))).toBe(400);
      expect(await statusOf(t.get("/now/1"))).toBe(400);
    });
  });

  describe("body", () => {
    it("rejects a body that is not JSON", async () => {
      for (const path of ["/skip", "/complete", "/batch-text/read", "/lookups"]) {
        expect(await statusOf(raw("POST", path, "{")), path).toBe(400);
      }
      expect(await statusOf(raw("PUT", "/levels", "{"))).toBe(400);
    });

    it("rejects a body that is not sent as JSON with 415", async () => {
      expect(await statusOf(raw("POST", "/skip", JSON.stringify({ studyItemId: ID }), "text/plain"))).toBe(415);
      expect(await statusOf(raw("PUT", "/levels", JSON.stringify({ levels: [] }), "application/x-www-form-urlencoded"))).toBe(415);
    });

    it("rejects a body over the limit with 413", async () => {
      const huge = JSON.stringify({ studyItemId: ID, pad: "x".repeat(70_000) });
      expect(await statusOf(raw("POST", "/skip", huge))).toBe(413);
    });

    it("rejects a key the request does not know", async () => {
      expect(await statusOf(t.send("POST", "/skip", { studyItemId: ID, extra: true }))).toBe(400);
      expect(await statusOf(t.send("PUT", "/levels", { levels: ["N5"], extra: true }))).toBe(400);
      expect(await statusOf(t.send("POST", "/lookups", { wordId: ID, extra: true }))).toBe(400);
      expect(await statusOf(t.send("POST", "/batch-text/read", { textId: ID, extra: true }))).toBe(400);
    });

    it("rejects levels that repeat past the number there are", async () => {
      expect(await statusOf(t.send("PUT", "/levels", { levels: Array.from({ length: 8 }, () => "N5") }))).toBe(400);
    });

    describe("a quiz", () => {
      const quiz = async () => {
        const [first] = (await t.batch()).items;
        return correct(first!.prompt);
      };
      const complete = async (change: (answer: Awaited<ReturnType<typeof quiz>>) => object) => t.send("POST", "/complete", { answers: [change(await quiz())] });

      it("rejects an unknown key on an answer or a facet", async () => {
        expect((await complete((a) => ({ ...a, extra: 1 }))).status).toBe(400);
        expect((await complete((a) => ({ ...a, facets: [{ ...a.facets[0], extra: 1 }] }))).status).toBe(400);
      });

      it("rejects an answer with no attempts list, an empty input or an input that is too long", async () => {
        expect((await complete((a) => ({ ...a, facets: [{ facet: "cloze", input: "x" }] }))).status).toBe(400);
        expect((await complete((a) => ({ ...a, facets: [{ facet: "cloze", input: "", attempts: [] }] }))).status).toBe(400);
        expect((await complete((a) => ({ ...a, facets: [{ facet: "cloze", input: "x".repeat(501), attempts: [] }] }))).status).toBe(400);
      });

      it("rejects a taken card that comes with typed input, or that is not a Study Item id", async () => {
        expect((await complete((a) => ({ ...a, taken: a.studyItemId }))).status).toBe(400);
        expect((await complete((a) => ({ ...a, taken: "nope", facets: [{ facet: "cloze", input: "", attempts: [] }] }))).status).toBe(400);
      });

      it("rejects too many tries, a negative time and more answers than a batch", async () => {
        expect((await complete((a) => ({ ...a, facets: [{ facet: "cloze", input: "x", attempts: Array.from({ length: 101 }, () => "x") }] }))).status).toBe(400);
        expect((await complete((a) => ({ ...a, timeToAnswerMs: -1 }))).status).toBe(400);
        const answer = await quiz();
        expect((await t.send("POST", "/complete", { answers: Array.from({ length: 21 }, () => answer) })).status).toBe(400);
      });
    });
  });
});
