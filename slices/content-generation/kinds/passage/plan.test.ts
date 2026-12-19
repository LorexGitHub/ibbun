import { describe, expect, it } from "vitest";
import { lengthRange, TextPlan } from "./plan.ts";

const ok = { givenIds: ["a"], length: { min: 0, max: 100_000 } };

describe("TextPlan", () => {
  it("accepts a plan at its bounds", () => {
    expect(TextPlan.safeParse(ok).success).toBe(true);
    expect(TextPlan.safeParse({ ...ok, givenIds: Array.from({ length: 500 }, () => "x".repeat(100)) }).success).toBe(true);
  });

  it.each([
    ["an empty id", { ...ok, givenIds: [""] }],
    ["an id over 100 characters", { ...ok, givenIds: ["x".repeat(101)] }],
    ["more than 500 ids", { ...ok, givenIds: Array.from({ length: 501 }, () => "x") }],
    ["a negative length", { ...ok, length: { min: -1, max: 10 } }],
    ["a fractional length", { ...ok, length: { min: 1.5, max: 10 } }],
    ["a length over 100000", { ...ok, length: { min: 0, max: 100_001 } }],
    ["a minimum over 100000", { ...ok, length: { min: 100_001, max: 100_001 } }],
    ["an unknown key", { ...ok, extra: 1 }],
  ])("refuses %s", (_, plan) => {
    expect(TextPlan.safeParse(plan).success).toBe(false);
  });
});

describe("lengthRange", () => {
  it("is half to one and a half times the target", () => {
    expect(lengthRange(100)).toEqual({ min: 50, max: 150 });
    expect(lengthRange(137)).toEqual({ min: 69, max: 206 });
  });
});
