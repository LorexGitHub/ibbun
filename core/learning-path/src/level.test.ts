import { describe, expect, it } from "vitest";
import { ACTIVE_LEVELS, ActiveLevel, DEFAULT_ACTIVE_LEVELS, levelOfItem, normaliseLevels } from "./level.ts";
import { pathItem } from "./tests/items.ts";

describe("Active Levels", () => {
  it("are N5 to N1 then Unlevelled, and a new Learner starts at N5", () => {
    expect(ACTIVE_LEVELS).toEqual(["N5", "N4", "N3", "N2", "N1", "unlevelled"]);
    expect(DEFAULT_ACTIVE_LEVELS).toEqual(["N5"]);
  });

  it("refuse unknown levels, including old Track keys", () => {
    expect(ActiveLevel.safeParse("N6").success).toBe(false);
    expect(ActiveLevel.safeParse("N5:grammar_point").success).toBe(false);
  });

  it("normalise to level order", () => {
    expect(normaliseLevels(["N3", "unlevelled", "N5"])).toEqual(["N5", "N3", "unlevelled"]);
  });

  it("put an item with no JLPT Level in Unlevelled", () => {
    expect(levelOfItem(pathItem("grammar_point", null))).toBe("unlevelled");
    expect(levelOfItem(pathItem("grammar_point", "N2"))).toBe("N2");
  });
});
