import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { nextPassageIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { textsIn } from "@ibbun/progress/memory";
import { Batch, CompleteResponse } from "../contract.ts";
import slice from "../register.ts";
import { parsed } from "../server/parsed.ts";

const setUp = async () => {
  const memory = createMemory();
  const { id } = await learnersIn(memory).add({ email: "a@x.test" });
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: id, role: "learner" }) } });
  return { memory, api, id };
};

const send = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("the learn slice in a trial", () => {
  it("teaches from memory, remembers what was learned, and writes the texts at once on the 3rd batch", async () => {
    const { memory, api, id } = await setUp();
    await learnersIn(memory).changePreferences(id, { batchSize: 3 });
    const learn = async () => {
      const { items } = parsed(Batch, await (await api.request("/batch")).json());
      const answers = items.map(({ prompt }) => ({ studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facets: [{ facet: "cloze", input: prompt.sentence.target, attempts: [] }] }));
      const { story } = parsed(CompleteResponse, await (await api.request("/complete", send("POST", { answers }))).json());
      return { ids: items.map((i) => i.prompt.studyItemId).sort(), story };
    };
    const [first, second, third] = [await learn(), await learn(), await learn()];
    expect([first.story, second.story]).toEqual([{ status: "counting" }, { status: "counting" }]);
    const all = [...first.ids, ...second.ids, ...third.ids];
    expect(new Set(all).size).toBe(9);
    expect(third.story).toMatchObject({ status: "writing", cards: all.slice(0, 5).map((studyItemId) => ({ studyItemId })) });
    const text = await (await api.request(`/batch-text?ids=${all.slice(0, 5).join(",")}`)).json();
    expect(text).toMatchObject({ status: "ready", text: { title: "日曜日の公園" } });
    expect(await textsIn(memory).batchTexts(id)).toMatchObject([
      { episode: 1, level: "N5", studyItemIds: all.slice(0, 5), episodeSummary: "", cast: [] },
      { episode: 2, level: "N5", studyItemIds: all.slice(5) },
    ]);
  });
});
