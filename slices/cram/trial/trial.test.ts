import { createMemory, type Memory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import slice from "../register.ts";

const LEARNER = "00000001-0000-7000-8000-000000000001" as never;

const setUp = async () => {
  const memory = createMemory();
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: LEARNER, role: "learner" }) } });
  return { memory, api };
};

const points = async (memory: Memory) => (await contentGraphIn(memory).levelList("N5", "grammar_point")).map((p) => p.id);

describe("the cram slice in a trial", () => {
  it("asks about the Grammar Points in memory", async () => {
    const { memory, api } = await setUp();
    const [id] = await points(memory);
    expect(await (await api.request("/items?level=N5")).json()).toHaveLength(10);
    const question = await (await api.request(`/items/${id}/question`)).json();
    expect(question.studyItemId).toBe(id);
  });
});
