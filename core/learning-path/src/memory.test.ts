import { contentGraphIn } from "@ibbun/content-graph/memory";
import { progressIn } from "@ibbun/progress/memory";
import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { learningPathIn } from "./memory.ts";

const LEARNER = "00000001-0000-7000-8000-000000000001" as never;

describe("the learning path in a page's memory", () => {
  it("offers that memory's Grammar Points and leaves out the ones studied there", async () => {
    const memory = createMemory();
    const path = learningPathIn(memory);
    expect(learningPathIn(memory)).toBe(path);
    const all = (await contentGraphIn(memory).levelList("N5", "grammar_point")).map((p) => p.id);
    const [first, ...rest] = await path.next(LEARNER, 10);
    expect([first, ...rest].sort()).toEqual([...all].sort());
    await progressIn(memory).record({ learnerId: LEARNER, studyItemId: first!, kind: "manual", passed: true, at: new Date().toISOString(), source: "learn-skip" });
    expect(await path.next(LEARNER, 10)).toEqual(rest);
  });
});
