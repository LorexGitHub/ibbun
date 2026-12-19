import { describe, expect, it } from "vitest";
import { seededRng, shuffled } from "./rng.ts";

describe("seededRng", () => {
  it("gives the same fixed sequence for a seed", () => {
    const rng = seededRng("a");
    expect([rng(), rng(), rng()]).toEqual([0.8838591773528606, 0.45248933089897037, 0.21431294991634786]);
  });
});

describe("shuffled", () => {
  it("returns a fixed permutation for a seed and leaves the input alone", () => {
    const input = [1, 2, 3, 4, 5, 6];
    const rng = seededRng("b");
    expect(shuffled(input, rng)).toEqual([4, 5, 1, 3, 2, 6]);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rng()).toBe(0.016518460819497705);
  });
});
