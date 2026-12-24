import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { nextPassageIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { textsIn } from "@ibbun/progress/memory";
import slice from "../register.ts";

const setUp = async () => {
  const memory = createMemory();
  const { id } = await learnersIn(memory).add({ email: "a@x.test" });
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: id, role: "learner" }) } });
  return { memory, api, id };
};

const send = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

type Item = { prompt: { studyItemId: string; exampleId: string; sentence: { target: string } } };

describe("the learn slice in a trial", () => {
  it("teaches from memory, remembers what was learned, and gives each batch its own text at once", async () => {
    const { memory, api, id } = await setUp();
    const learn = async () => {
      const { items } = (await (await api.request("/batch")).json()) as { items: Item[] };
      const answers = items.map(({ prompt }) => ({ studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facets: [{ facet: "cloze", input: prompt.sentence.target, attempts: [] }] }));
      expect(await (await api.request("/complete", send("POST", { answers }))).json()).toEqual({ recorded: 5 });
      const ids = items.map((i) => i.prompt.studyItemId);
      expect(await (await api.request("/batch-text", send("POST", { studyItemIds: ids }))).json()).toEqual({ enqueued: true });
      return { ids, text: await (await api.request(`/batch-text?ids=${ids.join(",")}`)).json() };
    };
    const first = await learn();
    const second = await learn();
    expect(second.ids.filter((i) => first.ids.includes(i))).toEqual([]);
    expect(first.text).toMatchObject({ status: "ready", text: { title: "日曜日の公園" } });
    expect(second.text).toMatchObject({ status: "ready", text: { title: "雨の日" } });
    expect(await textsIn(memory).batchTexts(id)).toMatchObject([
      { episode: 1, level: "N5", studyItemIds: first.ids, episodeSummary: "", cast: [] },
      { episode: 2, level: "N5", studyItemIds: second.ids },
    ]);
    expect(await (await api.request("/batch")).json()).toMatchObject({ items: [] });
  });
});
