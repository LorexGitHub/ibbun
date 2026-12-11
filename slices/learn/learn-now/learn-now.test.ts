import { describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeLearners } from "@ibbun/learner/testing";
import { createFakeLearningPath } from "@ibbun/learning-path/testing";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { StudyItemId, type LearnerId } from "@ibbun/shared";
import type { Batch, CompleteRequest, QuizPrompt } from "../contract.ts";
import { createLearnApi } from "../server/learn-api.ts";

const NOW = new Date("2026-11-06T09:00:00.000Z");

const setup = async () => {
  const fixture = n5Fixture();
  const sessions = createFakeSessionResolver();
  const learners = createFakeLearners();
  const progress = createFakeProgress();
  const contentGraph = createFakeContentGraph(fixture.graph);
  const learningPath = createFakeLearningPath({ contentGraph, progress });
  const learner = await learners.add({ email: "a@example.com" });
  const headers = sessions.signIn({ learnerId: learner.id, role: "learner" });
  const api = createLearnApi({ sessions, learners, progress, contentGraph, learningPath, jobs: createFakeJobs(), texts: createFakeTexts(), now: () => NOW });
  const send = (method: string, path: string, body?: unknown) =>
    api.request(path, {
      method,
      headers: new Headers([...headers, ["content-type", "application/json"]]),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const get = async <T>(path: string) => (await api.request(path, { headers })).json() as Promise<T>;
  return { fixture, learner: learner.id as LearnerId, learners, learningPath, progress, send, get, api, headers };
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

/** A Study Item that is locked: the Learning Path would not offer it first. */
const lockedItem = async (t: Awaited<ReturnType<typeof setup>>) => {
  const [first] = await t.learningPath.next(t.learner, 1);
  const pending = (await t.get<Batch>("/batch")).items.map((i) => i.lesson.studyItemId);
  const all = await Promise.all(pending.map(async (id) => ((await t.learningPath.isLocked(t.learner, id)) ? id : null)));
  return all.find((id) => id !== null && id !== first) ?? null;
};

describe("Learn now", () => {
  it("teaches a Grammar Point with its dependencies pulled in, as forItem() says", async () => {
    const t = await setup();
    const id = (await t.get<Batch>("/batch")).items[0]!.lesson.studyItemId;
    const expected = await t.learningPath.forItem(t.learner, id);
    const batch = await t.get<Batch>(`/now/${id}`);
    expect(batch.items.map((i) => i.lesson.studyItemId)).toEqual(expected);
    expect(batch.items.map((i) => i.lesson.studyItemId)).toContain(id);
    expect(batch.items[0]).toHaveProperty("prompt");
  });

  it("refuses a Word or a Kanji: only Grammar Points are taught", async () => {
    const t = await setup();
    const other = t.fixture.graph.studyItem.find((i) => i.type !== "grammar_point")!.id;
    expect((await t.send("GET", `/now/${other}`)).status).toBe(404);
    expect((await t.send("POST", "/skip", { studyItemId: other, now: true })).status).toBe(404);
  });

  it("offers a locked item too", async () => {
    const t = await setup();
    const id = await lockedItem(t);
    expect(id).not.toBeNull();
    const batch = await t.get<Batch>(`/now/${id}`);
    expect(batch.items.map((i) => i.lesson.studyItemId)).toContain(id);
  });

  it("refuses an item that does not exist, and an id that is not one", async () => {
    const t = await setup();
    const missing = StudyItemId.parse("00000000-0000-4000-8000-000000000999");
    expect((await t.send("GET", `/now/${missing}`)).status).toBe(404);
    expect((await t.send("GET", "/now/nope")).status).toBe(400);
    expect((await t.api.request("/now/x")).status).toBe(401);
  });

  it("counts a passed item as introduced, so its Track skips it", async () => {
    const t = await setup();
    const id = await lockedItem(t);
    const batch = await t.get<Batch>(`/now/${id}`);
    await t.send("POST", "/complete", { now: true, answers: batch.items.map((i) => correct(i.prompt)) });
    expect(await t.progress.item(t.learner, id!)).toMatchObject({ introduced: true });
    const offered = (await t.get<Batch>("/batch")).items.map((i) => i.lesson.studyItemId);
    expect(offered).not.toContain(id);
  });

  it("records I know this as introduced", async () => {
    const t = await setup();
    const id = await lockedItem(t);
    expect((await t.send("POST", "/skip", { studyItemId: id, now: true })).status).toBe(200);
    expect(await t.progress.item(t.learner, id!)).toMatchObject({ known: true, introduced: true });
  });
});
