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

const send = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const points = async (memory: Memory) => (await contentGraphIn(memory).levelList("N5", "grammar_point")).map((p) => p.id);

describe("the placement slice in a trial", () => {
  it("makes the Grammar Points a Learner marks Known in memory", async () => {
    const { memory, api } = await setUp();
    const ids = await points(memory);
    expect((await (await api.request("/N5")).json()).items).toHaveLength(10);
    expect(await (await api.request("/N5", send("POST", { studyItemIds: ids }))).json()).toEqual({ recorded: 10 });
    expect((await progressIn(memory).known(LEARNER)).sort()).toEqual([...ids].sort());
  });
});
