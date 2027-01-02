import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, changePreferences, type Preferences } from "./preferences.ts";

describe("DEFAULT_PREFERENCES", () => {
  it("follows the specs: Mixed furigana, romaji converted, English only, a Batch Text every 3 batches", () => {
    expect(DEFAULT_PREFERENCES).toMatchObject({
      furigana: "mixed",
      convertRomaji: true,
      explanations: "english",
      batchTextEvery: 3,
    });
  });

  it("sets no daily limit until the Learner chooses one", () => {
    expect(DEFAULT_PREFERENCES).toMatchObject({ newPerDay: null, reviewsPerDay: null });
  });
});

describe("changePreferences", () => {
  const current: Preferences = { ...DEFAULT_PREFERENCES, furigana: "on", batchSize: 7 };

  it("changes only what the change names", () => {
    expect(changePreferences(current, { convertRomaji: false })).toEqual({ ...current, convertRomaji: false });
  });

  it("keeps the current preferences for an empty change", () => {
    expect(changePreferences(current, {})).toEqual(current);
  });

  it.each([
    [{ furigana: "sometimes" }],
    [{ explanations: "none" }],
    [{ batchSize: 0 }],
    [{ batchSize: 21 }],
    [{ batchSize: 2.5 }],
    [{ dailyBudget: 15 }],
    [{ newPerDay: 0 }],
    [{ newPerDay: 101 }],
    [{ newPerDay: "5" }],
    [{ reviewsPerDay: 0 }],
    [{ reviewsPerDay: 1001 }],
    [{ reviewsPerDay: 2.5 }],
    [{ convertRomaji: "yes" }],
    [{ theme: "dark" }],
    [{ examMode: true }],
    [{ slowAudio: true }],
    [{ furigana: null }],
    [{ batchSize: "5" }],
    [{ batchSize: Number.NaN }],
    [{ batchSize: Infinity }],
    [{ batchTextEvery: 0 }],
    [{ batchTextEvery: 2 }],
    [{ batchTextEvery: 4 }],
    [{ batchTextEvery: 6 }],
    [{ batchTextEvery: "3" }],
    [{ batchTextEvery: null }],
    [{ batchTextEvery: [3] }],
    [{ furigana: "on", extra: 1 }],
    [null],
    [[]],
    ["on"],
    [5],
    [undefined],
  ])("refuses %j", (change) => {
    expect(() => changePreferences(current, change)).toThrow();
  });

  it.each([
    [{ batchSize: 1 }],
    [{ batchSize: 20 }],
    [{ newPerDay: 1 }],
    [{ newPerDay: 100 }],
    [{ newPerDay: null }],
    [{ reviewsPerDay: 1 }],
    [{ reviewsPerDay: 1000 }],
    [{ reviewsPerDay: null }],
    [{ explanations: "japanese" }],
    [{ explanations: "both" }],
    [{ furigana: "off" }],
    [{ batchTextEvery: 3 }],
    [{ batchTextEvery: 5 }],
  ])("accepts the edge value %j", (change) => {
    expect(changePreferences(current, change)).toEqual({ ...current, ...change });
  });
});
