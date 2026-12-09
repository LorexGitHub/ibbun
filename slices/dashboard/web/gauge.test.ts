import { describe, expect, it } from "vitest";
import { GAUGE_MAX, waterFor } from "./gauge.ts";

describe("waterFor", () => {
  it("keeps one low and high tide, so Today and a level's page share a sea", () => {
    expect(waterFor(0)).toMatchObject({ low: 0.36, high: 0.66 });
    expect(waterFor(12)).toMatchObject({ low: 0.36, high: 0.66 });
  });

  it("rests at low tide when nothing is due, and reads the gauge in thirtieths", () => {
    expect(waterFor(0)).toMatchObject({ at: 0 });
    expect(waterFor(15)).toMatchObject({ at: 0.5 });
    expect(waterFor(GAUGE_MAX)).toMatchObject({ at: 1 });
  });

  it("stops rising above the top of the gauge", () => {
    expect(waterFor(31)).toMatchObject({ at: 1 });
    expect(waterFor(500)).toMatchObject({ at: 1 });
  });
});
