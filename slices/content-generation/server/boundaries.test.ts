import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring } from "@ibbun/content-graph/testing";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeLlm, loadLlmConfig } from "@ibbun/llm";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { alertExhausted } from "./budget.ts";
import { contentGeneration } from "./generate.ts";
import { world } from "./world.testing.ts";

const setup = () => {
  const w = world();
  const auth = createFakeAuthoring(w.graph, { now: () => new Date("2026-11-21T09:00:00Z"), newId: randomUUID });
  const jobs = createFakeJobs();
  const llm = createFakeLlm({ config: loadLlmConfig({}), answer: () => ({ text: "せつめい。" }) });
  const generation = contentGeneration({ auth, llm, jobs, progress: createFakeProgress(), texts: createFakeTexts(), config: { dailyTokenBudget: 1_000_000, batchTextShare: 0.5, batchTextRetries: 2 } });
  return { ...w, auth, jobs, llm, generation };
};

const learnerId = randomUUID();
const itemId = randomUUID();

describe("content.generate payload", () => {
  it.each([
    ["an id that is not a uuid", { requestId: "r1" }],
    ["no request", {}],
    ["a key it should not have", { requestId: randomUUID(), extra: 1 }],
    ["empty feedback", { requestId: randomUUID(), feedback: "" }],
    ["feedback of 5001 characters", { requestId: randomUUID(), feedback: "x".repeat(5001) }],
  ])("is refused with %s", async (_, payload) => {
    await expect(setup().generation.generate(payload)).rejects.toThrow(/content.generate payload/);
  });
});

describe("batch-text.generate payload", () => {
  it.each([
    ["a key it should not have", { learnerId, level: "N5", itemIds: [itemId], extra: 1 }],
    ["no items", { learnerId, level: "N5", itemIds: [] }],
    ["an unknown level", { learnerId, level: "N9", itemIds: [itemId] }],
  ])("is refused with %s and opens no request", async (_, payload) => {
    const t = setup();
    await expect(t.generation.requestBatchText(payload)).rejects.toThrow(/batch text context/);
    expect(await t.auth.rows("generationRequest")).toEqual([]);
  });
});

describe("practice.generate payload", () => {
  it.each([
    ["a key it should not have", { learnerId, practiceTextId: randomUUID(), level: "N5", kind: "passage", extra: 1 }],
    ["an unknown kind", { learnerId, practiceTextId: randomUUID(), level: "N5", kind: "essay" }],
    ["a text id that is not a uuid", { learnerId, practiceTextId: "t1", level: "N5", kind: "passage" }],
  ])("is refused with %s", async (_, payload) => {
    await expect(setup().generation.requestPracticeText(payload)).rejects.toThrow(/practice.generate payload/);
  });
});

describe("a Generation Request whose reason is ours but unreadable", () => {
  it("uses an attempt and asks again, never guessing a context", async () => {
    const t = setup();
    const request = await t.auth.requestGeneration({ targetId: randomUUID(), kind: "batch-text", reason: 'batch-text {"level":"N9"}' });
    await t.generation.generate({ requestId: request.id });
    expect(t.llm.calls()).toHaveLength(0);
    expect((await t.auth.rows("generationRequest", { id: request.id }))[0]!.attempts).toBe(1);
    expect(t.jobs.pending()).toEqual(["content.generate"]);
  });
});

describe("a budget alert in the queue", () => {
  it("fails when its detail does not name a pool", async () => {
    const t = setup();
    await t.auth.enqueue({ reason: "budget exhausted", detail: { pool: "everyone" } });
    await expect(alertExhausted(t.auth, "general")).rejects.toThrow(/budget exhausted detail/);
  });

  it("is not duplicated for a pool that already has one", async () => {
    const t = setup();
    await alertExhausted(t.auth, "general");
    await alertExhausted(t.auth, "general");
    await alertExhausted(t.auth, "learner");
    expect(await t.auth.queue({ reason: "budget exhausted" })).toHaveLength(2);
  });
});
