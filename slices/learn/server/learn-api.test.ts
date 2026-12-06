import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, emptyGraph, n5Fixture, type Graph, type Token } from "@ibbun/content-graph/testing";
import type { Word } from "@ibbun/content-graph";
import { BatchTextGenerate } from "@ibbun/content-graph/jobs";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeLearners } from "@ibbun/learner/testing";
import { createFakeLearningPath } from "@ibbun/learning-path/testing";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { StudyItemId, type LearnerId } from "@ibbun/shared";
import { BATCH_TEXT_LIMIT_24H, type Batch, type BatchTextStatus, type CompleteRequest, type QuizPrompt, type State } from "../contract.ts";
import { createLearnApi } from "./learn-api.ts";

/** The N5 fixture has no Listening Clip, so every item has a lesson and a question. */
type TaughtBatch = Omit<Batch, "items"> & { items: Extract<Batch["items"][number], { lesson: unknown }>[] };
import { lookupView } from "./reading.ts";

const NOW = new Date("2026-11-06T09:00:00.000Z");
const DAY_MS = 86_400_000;

const setup = async (mutate: (graph: ReturnType<typeof n5Fixture>["graph"]) => void = () => undefined) => {
  const fixture = n5Fixture();
  mutate(fixture.graph);
  const sessions = createFakeSessionResolver();
  const learners = createFakeLearners();
  const progress = createFakeProgress();
  const contentGraph = createFakeContentGraph(fixture.graph);
  const learningPath = createFakeLearningPath({ contentGraph, progress });
  const learner = await learners.add({ email: "a@example.com" });
  const headers = sessions.signIn({ learnerId: learner.id, role: "learner" });
  const api = createLearnApi({ sessions, learners, progress, contentGraph, learningPath, jobs: createFakeJobs(), texts: createFakeTexts(), now: () => NOW });
  const send = (method: string, path: string, body?: unknown, as: Headers = headers) =>
    api.request(path, {
      method,
      headers: new Headers([...as, ["content-type", "application/json"]]),
      body: body === undefined || method === "GET" ? undefined : JSON.stringify(body),
    });
  const get = (path: string, as: Headers = headers) => api.request(path, { headers: as });
  const batch = async () => (await (await get("/batch")).json()) as TaughtBatch;
  const state = async () => (await (await get("/state")).json()) as State;
  const prefer = (change: object) => learners.changePreferences(learner.id, change);
  return { fixture, learner: learner.id as LearnerId, learningPath, progress, send, get, batch, state, prefer };
};

const answerFor = (facet: QuizPrompt["facets"][number]) => {
  if (facet.answerData.facet === "meaning") return facet.answerData.meanings[0]!.text;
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
    const idsOf = async (path: string) => ((await (await levelled.get(path)).json()) as TaughtBatch).items.map((i) => i.lesson.studyItemId);
    const n3 = await idsOf("/batch?level=N3");
    expect(n3).toHaveLength(1);
    expect(await idsOf("/batch")).not.toContain(n3[0]);
    expect(await idsOf("/batch?level=N2")).toEqual([]);
    expect(await idsOf("/batch?level=everything")).toEqual(await idsOf("/batch"));
  });

  it("refuses a request with no session", async () => {
    for (const [method, path] of [["GET", "/state"], ["PUT", "/tracks"], ["GET", "/batch"], ["POST", "/skip"], ["POST", "/complete"]] as const) {
      expect((await t.send(method, path, {}, new Headers())).status, path).toBe(401);
    }
  });

  describe("the Active Level grid", () => {
    it("starts as N5, with the Learner's batch size and no daily limit", async () => {
      expect(await t.state()).toEqual({ activeTracks: [{ level: "N5", type: "grammar_point" }], batchSize: 5 });
    });

    it("replaces the Active Levels and drops every Track that is not a Grammar Point", async () => {
      const response = await t.send("PUT", "/tracks", { tracks: [{ level: "N3", type: "grammar_point" }, { level: "N5", type: "kanji" }, { level: "N4", type: "grammar_point" }] });
      expect(((await response.json()) as State).activeTracks).toEqual([
        { level: "N4", type: "grammar_point" },
        { level: "N3", type: "grammar_point" },
      ]);
      expect(await t.learningPath.activeLevels(t.learner)).toEqual(["N4", "N3"]);
    });

    it("refuses a Track that does not exist, and a malformed body", async () => {
      expect((await t.send("PUT", "/tracks", { tracks: [{ level: "N9", type: "word" }] })).status).toBe(400);
      expect((await t.send("PUT", "/tracks", "not json")).status).toBe(400);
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

    it.skip("teaches a Kanji, a Word and a Grammar Point, each with an Example", async () => {
      await t.prefer({ batchSize: 20 });
      const { items } = await t.batch();
      const lessonOf = (type: string) => items.find((i) => i.lesson.type === type)!.lesson;
      expect(lessonOf("kanji").reading).toBeNull();
      expect(lessonOf("kanji").meanings.length).toBeGreaterThan(0);
      expect(lessonOf("kanji").details.map((d) => d.label)).toContain("Strokes");
      expect(lessonOf("word").reading).toEqual(expect.any(String));
      expect(lessonOf("word").details[0]!.label).toBe("Part of speech");
      expect(lessonOf("grammar_point").details.map((d) => d.label)).toEqual(expect.arrayContaining(["Formation", "Register"]));
      for (const { lesson, prompt } of items) {
        expect(lesson.example.japanese).toBe(prompt.sentence.before + prompt.sentence.target + prompt.sentence.after);
        expect(prompt.japaneseExplanation).not.toBeNull();
      }
    });

    it("quizzes a Kanji on its reading and meaning, a Word and a Grammar Point as a cloze", async () => {
      await t.prefer({ batchSize: 20 });
      const { items } = await t.batch();
      for (const { prompt } of items) {
        expect(prompt.facets.map((f) => f.facet)).toEqual(prompt.type === "kanji" ? ["reading", "meaning"] : ["cloze"]);
        expect(prompt.mode).toBe(prompt.type === "kanji" ? "highlight" : "blank");
      }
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
        bareId = StudyItemId.parse(graph.studyItem.find((s) => s.type === "kanji")!.id);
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
      expect(await response.json()).toEqual({ recorded: prompts.length });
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
      expect((await t.send("POST", "/complete", { answers })).status).toBe(422);
    });

    it.skip("passes a Kanji only when both facets are right, and refuses an answer that leaves one out", async () => {
      await t.prefer({ batchSize: 20 });
      const kanji = (await t.batch()).items.find((i) => i.prompt.type === "kanji")!.prompt;
      const wrong = correct(kanji);
      wrong.facets[1]!.input = "zzzzzz";
      expect((await t.send("POST", "/complete", { answers: [wrong] })).status).toBe(422);
      const partial = correct(kanji);
      partial.facets = partial.facets.slice(0, 1);
      expect((await t.send("POST", "/complete", { answers: [partial] })).status).toBe(422);
      expect((await t.send("POST", "/complete", { answers: [correct(kanji)] })).status).toBe(200);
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
      const missing = StudyItemId.parse("00000000-0000-4000-8000-000000000999");
      expect((await t.send("POST", "/skip", { studyItemId: missing })).status).toBe(404);
      expect((await t.send("POST", "/skip", { studyItemId: "nope" })).status).toBe(400);
    });

    it("refuses a malformed quiz answer with a 400 and says why", async () => {
      const res = await t.send("POST", "/clip/answer", { nonsense: true });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ message: "not a valid answer" });
    });
  });
});

const ID = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const PASSAGE = ID(100);
const TABERU = ID(10);
const MIRU = ID(11);
const NOMU = ID(12);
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
    audioKey: null, audioVoice: null, unlevelledWordCount: 0, ...life,
  });
  const word = (id: string, form: string, level: "N5" | "N3" | null, n: number) => {
    graph.studyItem.push({ id, type: "word", ...life });
    graph.word.push({ studyItemId: id, priorityTags: [], usuallyKana: false });
    graph.wordForm.push({ id: ID(n), wordId: id, position: 0, text: form, ...life });
    graph.wordReading.push({ id: ID(n + 1), wordId: id, position: 0, text: form, pitchAccent: null, ...life });
    graph.wordSense.push({ id: ID(n + 2), wordId: id, position: 0, partsOfSpeech: ["v1"], glosses: [`to ${form}`], ...life });
    if (level) graph.levelCandidate.push({ id: ID(n + 3), studyItemId: id, level, kind: "editorial", ...life });
  };
  word(TABERU, "食べる", "N5", 20);
  word(MIRU, "見る", "N3", 30);
  word(NOMU, "飲む", null, 40);
  graph.sentenceUsesWord.push(
    { id: ID(60), sentenceId: ID(2), wordId: TABERU, formId: null, readingId: null, senseId: null, spanStart: 0, spanEnd: 3, ...life },
    { id: ID(61), sentenceId: ID(2), wordId: MIRU, formId: null, readingId: null, senseId: null, spanStart: 3, spanEnd: 5, ...life },
  );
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
    sessions, learners, progress, contentGraph, jobs, texts,
    learningPath: createFakeLearningPath({ contentGraph, progress }),
    now: () => TEXT_NOW,
  });
  const post = (path: string, body: unknown) =>
    api.request(path, { method: "POST", headers: new Headers([...headers, ["content-type", "application/json"]]), body: JSON.stringify(body) });
  const status = async (ids: string[]) => (await (await api.request(`/batch-text?ids=${ids.join(",")}`, { headers })).json()) as BatchTextStatus;
  const record = (studyItemIds: string[], passageId = PASSAGE, at = TEXT_NOW.toISOString()) =>
    texts.record({ kind: "batch", learnerId: learner.id, passageId, at, level: "N5", episode: 1, studyItemIds: studyItemIds.map((i) => StudyItemId.parse(i)), episodeSummary: "", cast: ["たろう"] });
  return { learner, learners, progress, texts, jobs, post, status, record };
};

describe("the Batch Text hand-off", () => {
  let t: Awaited<ReturnType<typeof textSetup>>;
  beforeEach(async () => {
    t = await textSetup();
  });

  describe("enqueueing", () => {
    it("queues nothing in showcase mode", async () => {
      vi.stubEnv("SHOWCASE", "1");
      try {
        expect(await (await t.post("/batch-text", { studyItemIds: [TABERU, MIRU] })).json()).toEqual({ enqueued: false });
        expect(t.jobs.pending()).toEqual([]);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("queues batch-text.generate for the picked batch", async () => {
      const body = await (await t.post("/batch-text", { studyItemIds: [TABERU, MIRU] })).json();
      expect(body).toEqual({ enqueued: true });
      expect(t.jobs.pending()).toEqual([BatchTextGenerate.name]);
    });

    it("sends the batch's hardest level, an Unlevelled item counting as hardest", async () => {
      const seen: unknown[] = [];
      await t.jobs.work([{ contract: BatchTextGenerate, handle: async (p) => void seen.push(p) }]);
      await t.post("/batch-text", { studyItemIds: [TABERU, MIRU] });
      await t.post("/batch-text", { studyItemIds: [TABERU, NOMU] });
      await t.jobs.drain();
      expect(seen).toEqual([
        { learnerId: t.learner.id, level: "N3", itemIds: [TABERU, MIRU] },
        { learnerId: t.learner.id, level: "unlevelled", itemIds: [TABERU, NOMU] },
      ]);
    });

    it("queues nothing once the Learner has the limit in 24 h", async () => {
      for (let i = 0; i < BATCH_TEXT_LIMIT_24H; i++) await t.record([ID(500 + i)]);
      expect(await (await t.post("/batch-text", { studyItemIds: [TABERU] })).json()).toEqual({ enqueued: false });
      expect(t.jobs.pending()).toEqual([]);
    });

    it("counts only the last 24 h, so older texts do not use up the limit", async () => {
      for (let i = 0; i < BATCH_TEXT_LIMIT_24H; i++) await t.record([ID(500 + i)], PASSAGE, "2026-02-27T10:00:00Z");
      expect(await (await t.post("/batch-text", { studyItemIds: [TABERU] })).json()).toEqual({ enqueued: true });
    });

    it("does not queue a batch that already has its text", async () => {
      await t.record([MIRU, TABERU]);
      expect(await (await t.post("/batch-text", { studyItemIds: [TABERU, MIRU] })).json()).toEqual({ enqueued: false });
    });

    it("refuses a malformed batch", async () => {
      expect((await t.post("/batch-text", { studyItemIds: [] })).status).toBe(400);
    });
  });

  describe("waiting for the text", () => {
    it("says the text is still being prepared until generation wrote it", async () => {
      expect(await t.status([TABERU])).toEqual({ status: "preparing" });
    });

    it("says so while the passage is not approved", async () => {
      await t.record([TABERU], ID(999));
      expect(await t.status([TABERU])).toEqual({ status: "preparing" });
    });

    it("returns the approved text, batch Words and earlier Words highlighted differently", async () => {
      await t.record([TABERU]);
      await t.progress.record({ learnerId: t.learner.id, studyItemId: StudyItemId.parse(MIRU), kind: "learn", passed: true, at: "2026-02-01T10:00:00Z" });
      const status = await t.status([TABERU]);
      if (status.status !== "ready") throw new Error("not ready");
      expect(status.text.title).toBe("朝ごはん");
      expect(status.text.sentences[0]!.translation).toBe("I eat and see.");
      expect(status.text.sentences[0]!.runs.map((r) => [r.text, r.highlight])).toEqual([
        ["食べて", "batch"], ["見る", "earlier"], ["。", null],
      ]);
    });

    it("gives furigana to New Words under the default Mixed setting", async () => {
      await t.record([TABERU]);
      const status = await t.status([TABERU]);
      if (status.status !== "ready") throw new Error("not ready");
      expect(status.text.sentences[0]!.runs[0]!.reading).toBe("たべて");
    });
  });

  describe("lookups", () => {
    it("shows the Word and logs a lookup Review", async () => {
      const body = await (await t.post("/lookups", { wordId: TABERU })).json();
      expect(body).toEqual({ label: "食べる", reading: "食べる", meanings: ["to 食べる"] });
      expect((await t.progress.log(t.learner.id)).map((r) => r.kind)).toEqual(["lookup"]);
    });

    it("refuses what is not a Word", async () => {
      expect((await t.post("/lookups", { wordId: ID(999) })).status).toBe(404);
    });

    it("refuses a body that is not a lookup", async () => {
      expect((await t.post("/lookups", { wordId: "nope" })).status).toBe(400);
    });

    it("shows what it has of a Word with no forms, readings or glosses", () => {
      expect(lookupView({ forms: [], readings: [], senses: [] } as unknown as Word)).toEqual({ label: "", reading: null, meanings: [] });
    });
  });
});
