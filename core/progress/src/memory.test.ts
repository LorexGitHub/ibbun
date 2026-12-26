import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { clearedLevelsIn, comprehensionMarksIn, learnBatchesIn, lookupsIn, progressIn, textsIn } from "./memory.ts";

const LEARNER = "00000001-0000-7000-8000-000000000001" as never;

describe("progress in a page's memory", () => {
  it.each([
    ["progress", progressIn],
    ["texts", textsIn],
    ["lookups", lookupsIn],
    ["comprehension marks", comprehensionMarksIn],
    ["Learn batches", learnBatchesIn],
    ["cleared levels", clearedLevelsIn],
  ])("keeps one %s store per memory", (_, storeIn) => {
    const memory = createMemory();
    expect(storeIn(memory)).toBe(storeIn(memory));
    expect(storeIn(createMemory())).not.toBe(storeIn(memory));
  });

  it("starts with nothing studied", async () => {
    const memory = createMemory();
    expect(await progressIn(memory).log(LEARNER)).toEqual([]);
    expect(await textsIn(memory).batchTexts(LEARNER)).toEqual([]);
    expect(await lookupsIn(memory).list(LEARNER)).toEqual([]);
    expect(await comprehensionMarksIn(memory).forText(LEARNER, "00000001-0000-7000-8000-000000000002")).toEqual([]);
    expect(await learnBatchesIn(memory).untriggered(LEARNER)).toEqual([]);
    expect(await clearedLevelsIn(memory).levels(LEARNER)).toEqual([]);
  });
});
