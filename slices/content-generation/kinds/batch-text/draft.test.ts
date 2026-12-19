import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring } from "@ibbun/content-graph/testing";
import { world } from "../../server/world.testing.ts";
import { draftOf } from "./draft.ts";

const setup = () => {
  const w = world();
  const auth = createFakeAuthoring(w.graph, { now: () => new Date(0), newId: randomUUID });
  const passageId = randomUUID();
  w.graph.readingPassage.push({ id: passageId, title: "かいもの", form: "prose", comprehensionQuestions: [], ...w.life });
  const line = (text: string, position: number, retired = false) => {
    const sentenceId = randomUUID();
    w.graph.sentence.push({ id: sentenceId, text, translationEn: null, tokens: [], unlevelledWordCount: 0, ...w.life });
    w.graph.passageContainsSentence.push({ id: randomUUID(), passageId, sentenceId, position, speaker: null, ...w.life, retired });
    return sentenceId;
  };
  return { w, auth, passageId, line };
};

describe("draftOf", () => {
  it("joins the live Sentences in position order, however they are stored", async () => {
    const t = setup();
    t.line("二つ目。", 1);
    t.line("古い。", 0, true);
    t.line("一つ目。", 0);
    t.line("三つ目。", 2);
    expect(await draftOf(t.auth, t.passageId)).toEqual({ title: "かいもの", text: "一つ目。\n二つ目。\n三つ目。" });
  });

  it("skips a link whose Sentence is gone", async () => {
    const t = setup();
    const gone = t.line("消えた。", 0);
    t.line("残った。", 1);
    t.w.graph.sentence.splice(t.w.graph.sentence.findIndex((s) => s.id === gone), 1);
    expect(await draftOf(t.auth, t.passageId)).toEqual({ title: "かいもの", text: "残った。" });
  });

  it("is nothing without a passage", async () => {
    const t = setup();
    t.line("ある。", 0);
    expect(await draftOf(t.auth, randomUUID())).toBeUndefined();
  });

  it("is nothing for a passage with no live Sentences", async () => {
    const t = setup();
    t.line("古い。", 0, true);
    expect(await draftOf(t.auth, t.passageId)).toBeUndefined();
  });
});
