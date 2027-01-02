import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { contentGraphIn, nextPassageIn } from "@ibbun/content-graph/memory";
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

describe("the reading slice in a trial", () => {
  it("opens a text from memory and looks up a Word in it", async () => {
    const { memory, api } = await setUp();
    const passageId = nextPassageIn(memory);
    const text = await (await api.request(`/passages/${passageId}`)).json();
    expect(text.title).toBe("日曜日の公園");
    const wordId = text.sentences[0].runs[0].wordId;
    expect(await (await api.request("/lookups", send("POST", { kind: "word", targetId: wordId, passageId }))).json()).toMatchObject({ label: "私", meanings: ["I, me"] });
    expect(await (await api.request("/episodes")).json()).toEqual({ lead: null, unread: [], levels: [], stories: "on", samples: [] });
  });

  it("has a Practice Text ready at once when the level is cleared, up to the daily limit", async () => {
    const { memory, api, id: learnerId } = await setUp();
    const ask = async () => (await api.request("/practice/texts", send("POST", { level: "N5", passageType: "diary", length: "short" }))).json();
    expect(await ask()).toEqual({ message: "level not cleared" });
    for (const { id } of await contentGraphIn(memory).levelList("N5", "grammar_point")) {
      await progressIn(memory).record({ learnerId, studyItemId: id, kind: "manual", passed: true, at: new Date().toISOString(), source: "placement" });
    }
    const made = await ask();
    expect(made).toMatchObject({ status: "ready" });
    expect((await (await api.request(`/practice/texts/${made.id}`)).json()).title).toBe("日曜日の公園");
    for (let n = 1; n < 5; n++) expect(await ask()).toMatchObject({ status: "ready" });
    expect(await ask()).toEqual({ status: "limit" });
  });
});
