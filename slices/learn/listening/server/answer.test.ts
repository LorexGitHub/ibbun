import { describe, expect, it } from "vitest";
import type { Example } from "@ibbun/content-graph";
import { createFakeProgress } from "@ibbun/progress/testing";
import type { LearnerId, StudyItemId } from "@ibbun/shared";
import { answerClip } from "./answer.ts";

const LEARNER = "00000999-0000-7000-8000-000000000001" as LearnerId;
const CLIP = "00000999-0000-7000-8000-000000000010" as StudyItemId;
const NOW = new Date("2026-11-06T09:00:00.000Z");
const CHOICES = ["買い物", "勉強", "仕事", "料理"];

const example = { id: "example-1", comprehensionQuestion: { question: "何をしますか。", choices: CHOICES, answer: 0 } } as unknown as Example;

const setup = (found: Example | null = example) => {
  const progress = createFakeProgress();
  const run = (input: string, extra: object = {}) =>
    answerClip(
      { clips: { locate: async () => found }, progress, examMode: false, now: NOW },
      LEARNER,
      { studyItemId: CLIP, exampleId: "example-1", input, attempts: [], replays: 0, slow: false, ...extra },
    );
  return { progress, run };
};

describe("answerClip", () => {
  it("returns null when the clip has no such quiz question", async () => {
    const t = setup(null);
    expect(await t.run("買い物")).toBeNull();
    expect(await t.progress.log(LEARNER)).toEqual([]);
  });

  it("asks again, and stores nothing, when the input is not one of the choices", async () => {
    const t = setup();
    expect(await t.run("猫")).toEqual({ outcome: "retry" });
    expect(await t.progress.log(LEARNER)).toEqual([]);
  });

  it("fails a wrong choice with the right one, and stores nothing", async () => {
    const t = setup();
    expect(await t.run("勉強")).toEqual({ outcome: "fail", correctChoice: "買い物" });
    expect(await t.progress.log(LEARNER)).toEqual([]);
  });

  it("records one passing `learn` Review with the tries so far when the choice is right", async () => {
    const t = setup();
    expect(await t.run("買い物", { attempts: ["勉強"], timeToAnswerMs: 1200 })).toEqual({ outcome: "pass" });
    const log = await t.progress.log(LEARNER, CLIP);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      kind: "learn",
      passed: true,
      at: NOW.toISOString(),
      exampleId: "example-1",
      timeToAnswerMs: 1200,
      facets: [{ facet: "comprehension", rawInput: "買い物", outcome: "pass" }],
      attempts: [{ facet: "comprehension", input: "勉強" }],
    });
  });
});
