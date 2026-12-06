import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring } from "@ibbun/content-graph/testing";
import { world } from "../../server/world.ts";
import { subjectOf } from "./subject.ts";

const setup = () => {
  const w = world();
  const auth = createFakeAuthoring(w.graph, { now: () => new Date("2026-11-07T09:00:00Z"), newId: randomUUID });
  return { ...w, auth };
};

describe("the subject of a Reading Passage", () => {
  it("describes a Word by its forms, readings and senses, each in position order", async () => {
    const t = setup();
    const { graph, wordId, life } = t;
    graph.wordForm.length = 0;
    graph.wordReading.length = 0;
    graph.wordSense.length = 0;
    const row = (position: number, text: string) => ({ id: randomUUID(), wordId, position, text, ...life });
    graph.wordForm.push(row(2, "C"), row(0, "A"), row(1, "B"));
    graph.wordReading.push({ ...row(1, "べ"), pitchAccent: null }, { ...row(0, "あ"), pitchAccent: null });
    graph.wordSense.push(
      { id: randomUUID(), wordId, position: 1, partsOfSpeech: ["n", "vs"], glosses: ["second", "2nd"], ...life },
      { id: randomUUID(), wordId, position: 0, partsOfSpeech: ["v1"], glosses: ["first"], ...life },
    );

    const subject = await subjectOf(t.auth, wordId);

    expect(subject).toMatchObject({
      level: "N5",
      facts: ["Word: A、B、C", "Reading: あ、べ", "Meaning: first (v1)", "Meaning: second; 2nd (n, vs)"],
    });
    expect(subject!.recordIds).toHaveLength(1 + 3 + 2 + 2);
    expect(subject!.recordIds[0]).toBe(wordId);
  });

  it("still describes a Word that has forms but no readings, or readings but no forms", async () => {
    const noReadings = setup();
    noReadings.graph.wordReading.length = 0;
    expect(await subjectOf(noReadings.auth, noReadings.wordId)).not.toBeNull();

    const noForms = setup();
    noForms.graph.wordForm.length = 0;
    expect(await subjectOf(noForms.auth, noForms.wordId)).not.toBeNull();
  });

  it("has nothing to say about a Word with neither forms nor readings", async () => {
    const t = setup();
    t.graph.wordForm.length = 0;
    t.graph.wordReading.length = 0;
    expect(await subjectOf(t.auth, t.wordId)).toBeNull();
  });

  it("describes a Kanji by its literal, meanings and readings", async () => {
    const t = setup();
    expect(await subjectOf(t.auth, t.kanjiId)).toEqual({
      level: "N4",
      facts: ["Kanji: 食", "Meanings: eat", "On readings: ショク", "Kun readings: た.べる"],
      recordIds: [t.kanjiId],
    });
  });

  it("has nothing to say about a Kanji item without a Kanji row", async () => {
    const t = setup();
    t.graph.kanji.length = 0;
    expect(await subjectOf(t.auth, t.kanjiId)).toBeNull();
  });

  it("delegates a Grammar Point to the example-sentence subject", async () => {
    const t = setup();
    const subject = await subjectOf(t.auth, t.grammarId);
    expect(subject?.facts[0]).toBe("Grammar Point: 〜ます");
  });

  it("writes for the whole range of levels when the item has no level yet", async () => {
    const t = setup();
    t.graph.levelCandidate.length = 0;
    expect((await subjectOf(t.auth, t.wordId))?.level).toBe("N1");
  });

  it("has nothing to say about an item that is missing or not approved", async () => {
    const t = setup();
    expect(await subjectOf(t.auth, randomUUID())).toBeNull();
    t.graph.studyItem.find((i) => i.id === t.wordId)!.approval = "draft";
    expect(await subjectOf(t.auth, t.wordId)).toBeNull();
  });
});
