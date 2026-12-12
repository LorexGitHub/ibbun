import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseStrict } from "./parse.ts";
import { StudyItemId } from "@ibbun/shared";
import { isLevelCleared } from "./cleared-levels.ts";

const ids = (n: number) => Array.from({ length: n }, () => parseStrict(StudyItemId, randomUUID(), "id"));

describe("isLevelCleared", () => {
  const [a, b, other] = ids(3);
  it("is cleared only when every Grammar Point of the level is Known", () => {
    expect(isLevelCleared([a!, b!], [b!, other!, a!])).toBe(true);
    expect(isLevelCleared([a!, b!], [a!, other!])).toBe(false);
    expect(isLevelCleared([a!], [])).toBe(false);
  });
  it("is not cleared for a level with no Grammar Point", () => {
    expect(isLevelCleared([], [a!])).toBe(false);
  });
});
