import { describe, expect, it } from "vitest";
import { batchLength } from "./length.ts";

describe("batchLength", () => {
  it.each([
    [0, 250],
    [0.5, 300],
    [1, 350],
    [2, 350],
  ])("grows from 250 to 350 characters with the progress in a level: %f", (progress, target) => {
    for (const level of ["N5", "N4", "N3", "N2", "N1"] as const) expect(batchLength(level, progress)).toEqual({ target, min: 200, max: 500 });
  });

  it.each([
    [0, 250],
    [400, 300],
    [800, 350],
    [5000, 350],
  ])("grows an Unlevelled text with the number of Unlevelled points met: %i", (met, target) => {
    expect(batchLength("unlevelled", met)).toEqual({ target, min: 200, max: 500 });
  });
});
