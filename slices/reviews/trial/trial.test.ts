import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { progressIn } from "@ibbun/progress/memory";
import slice from "../register.ts";

const setUp = async () => {
  const memory = createMemory();
  const { id } = await learnersIn(memory).add({ email: "a@x.test" });
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: id, role: "learner" }) } });
  return { memory, api, id };
};

const send = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("the reviews slice in a trial", () => {
  it("asks what is due in memory, grades the answer and takes a flag without keeping it", async () => {
    const { memory, api, id: learnerId } = await setUp();
    const [point] = await contentGraphIn(memory).levelList("N5", "grammar_point");
    const studyItemId = point!.id;
    const longAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
    await progressIn(memory).record({ learnerId, studyItemId, kind: "learn", passed: true, at: longAgo });
    const { reviews } = await (await api.request("/due")).json();
    expect(reviews).toHaveLength(1);
    const { exampleId } = reviews[0];
    const answer = { kind: "srs", studyItemId, exampleId, facets: [{ facet: "cloze", input: "ぬぬぬ", attempts: [] }], hintsOpened: [], revealed: false };
    expect(await (await api.request("/answer", send("POST", answer))).json()).toMatchObject({ passed: false });
    expect((await progressIn(memory).log(learnerId)).map((r) => r.kind)).toEqual(["learn", "srs"]);
    const flagged = await api.request("/flag", send("POST", { studyItemId, exampleId, facet: "cloze" }));
    expect([flagged.status, await flagged.json()]).toEqual([201, { flagged: true }]);
  });
});
