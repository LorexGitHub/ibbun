import { describe, expect, it } from "vitest";
import { earlierItemCount, targetLength } from "./plan-numbers.ts";

describe("target length", () => {
  it("moves in a straight line from the shortest to the longest exam passage", () => {
    expect(targetLength("N5", 0)).toBe(80);
    expect(targetLength("N5", 0.5)).toBe(165);
    expect(targetLength("N5", 1)).toBe(250);
    expect(targetLength("N1", 0.25)).toBe(400);
  });

  it("stays in range when progress is out of bounds", () => {
    expect(targetLength("N3", -1)).toBe(100);
    expect(targetLength("N3", 2)).toBe(550);
  });

  it("brings back about one earlier item per 50 characters", () => {
    expect(earlierItemCount(80)).toBe(2);
    expect(earlierItemCount(1000)).toBe(20);
  });
});
