import { createMemory, type Memory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { progressIn } from "@ibbun/progress/memory";
import slice from "../register.ts";

const LEARNER = "00000001-0000-7000-8000-000000000001" as never;

const setUp = async () => {
  const memory = createMemory();
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: LEARNER, role: "learner" }) } });
  return { memory, api };
};

const points = async (memory: Memory) => (await contentGraphIn(memory).levelList("N5", "grammar_point")).map((p) => p.id);

describe("the browse slice in a trial", () => {
  it("lists the Grammar Points in memory with the Mastery earned there", async () => {
    const { memory, api } = await setUp();
    const [id] = await points(memory);
    await progressIn(memory).record({ learnerId: LEARNER, studyItemId: id!, kind: "manual", passed: true, at: new Date().toISOString(), source: "learn-skip" });
    const { items } = await (await api.request("/levels/N5")).json();
    expect(items).toHaveLength(10);
    expect(items.find((i: { id: string }) => i.id === id).mastery).not.toBe("new");
    expect(await (await api.request(`/items/${id}`)).json()).toMatchObject({ id, introduced: true });
  });
});
