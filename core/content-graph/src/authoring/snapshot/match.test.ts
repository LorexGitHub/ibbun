import { describe, expect, it } from "vitest";
import { matchSenses, moveSpan, similarity } from "./match.ts";

const sense = (...glosses: string[]) => ({ partsOfSpeech: ["v1"], glosses });

describe("similarity", () => {
  it("is the share of words two senses have in common", () => {
    expect(similarity(sense("to eat food"), sense("to drink food"))).toBe(0.5);
  });
});

describe("matchSenses", () => {
  it("matches identical senses one to one, even when they repeat", () => {
    expect(matchSenses([sense("a"), sense("a")], [sense("a"), sense("a")], 2)).toEqual([0, 1]);
  });

  it("matches a sense at exactly the threshold, and prefers the closest one", () => {
    expect(matchSenses([sense("to eat food")], [sense("to drink food")], 0.5)).toEqual([0]);
    expect(matchSenses([sense("to x y z"), sense("to eat food now")], [sense("to eat food")], 0.1)).toEqual([1]);
  });
});

describe("moveSpan", () => {
  it("finds a target that appears once, even at the very start", () => {
    expect(moveSpan("ab", "abc")).toEqual({ spanStart: 0, spanEnd: 2 });
    expect(moveSpan("c", "abc")).toEqual({ spanStart: 2, spanEnd: 3 });
  });

  it.each([["", "abc"], ["x", "abc"], ["a", "aba"]])("finds no single place for %j in %j", (target, text) => {
    expect(moveSpan(target, text)).toBeNull();
  });
});
