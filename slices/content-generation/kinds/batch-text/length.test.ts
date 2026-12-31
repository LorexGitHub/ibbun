import { describe, expect, it } from "vitest";
import { batchLength } from "./length.ts";

describe("batchLength", () => {
  it("grows with the number of Grammar Points", () => {
    expect(batchLength("N5", 80, 1)).toEqual({ target: 150, min: 100, max: 225 });
    expect(batchLength("N5", 80, 4)).toEqual({ target: 180, min: 100, max: 270 });
    expect(batchLength("N5", 80, 5)).toEqual({ target: 225, min: 113, max: 300 });
  });

  it("keeps an N5 text between 100 and 300 characters", () => {
    expect(batchLength("N5", 250, 4)).toEqual({ target: 250, min: 125, max: 300 });
    expect(batchLength("N5", 80, 20)).toEqual({ target: 300, min: 150, max: 300 });
  });

  it("follows the level's own length once that is longer, with no cap above N5", () => {
    expect(batchLength("N4", 100, 4)).toEqual({ target: 180, min: 100, max: 270 });
    expect(batchLength("N1", 1000, 4)).toEqual({ target: 1000, min: 500, max: 1500 });
    expect(batchLength("unlevelled", 200, 5)).toEqual({ target: 225, min: 113, max: 338 });
  });
});
