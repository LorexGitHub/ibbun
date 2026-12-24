import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { progressIn, textsIn } from "@ibbun/progress/memory";
import slice from "../register.ts";

const setUp = async () => {
  const memory = createMemory();
  const { id } = await learnersIn(memory).add({ email: "a@x.test" });
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: id, role: "learner" }) } });
  return { memory, api, id };
};

describe("the dashboard slice in a trial", () => {
  it("sums up what happened in memory", async () => {
    const { memory, api, id: learnerId } = await setUp();
    const [point] = await contentGraphIn(memory).levelList("N5", "grammar_point");
    await learnersIn(memory).changePreferences(learnerId, { batchSize: 7 });
    await progressIn(memory).record({ learnerId, studyItemId: point!.id, kind: "manual", passed: true, at: new Date().toISOString(), source: "learn-skip" });
    await textsIn(memory).record({
      kind: "batch", learnerId, passageId: "00000001-0000-7000-8000-000000000009", at: new Date().toISOString(), level: "N5", episode: 1, studyItemIds: [point!.id], episodeSummary: "", cast: [],
    });
    const today = await (await api.request("/today")).json();
    expect(today).toMatchObject({ batchSize: 7, streakDays: 1, unread: { next: { episode: 1 } } });
    expect(today.levels[0]).toMatchObject({ level: "N5", total: 10 });
  });
});
