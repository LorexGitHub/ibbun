import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import type { ClearedLevels } from "../cleared-levels.ts";

const learner = () => LearnerId.parse(randomUUID());
const ids = (n: number) => Array.from({ length: n }, () => StudyItemId.parse(randomUUID()));
const T0 = Date.parse("2026-11-01T00:00:00.000Z");
const day = (n: number) => new Date(T0 + n * 86_400_000);

/** Behaviour the real ClearedLevels and the fake share. */
export const clearedLevelsContract = (make: () => Promise<ClearedLevels>) => {
  describe("Cleared Levels", () => {
    it("records the first time every Grammar Point of a level is Known, and says so", async () => {
      const cleared = await make();
      const l = learner();
      const [a, b] = ids(2);
      expect(await cleared.check(l, "N5", [a!, b!], [a!], day(0))).toBe(false);
      expect(await cleared.levels(l)).toEqual([]);
      expect(await cleared.check(l, "N5", [a!, b!], [b!, a!], day(1))).toBe(true);
      expect(await cleared.levels(l)).toEqual([{ level: "N5", at: day(1).toISOString() }]);
    });

    it("keeps a level cleared when a Grammar Point joins it later, and keeps the first time", async () => {
      const cleared = await make();
      const l = learner();
      const [a, b] = ids(2);
      await cleared.check(l, "N4", [a!], [a!], day(1));
      expect(await cleared.check(l, "N4", [a!, b!], [a!], day(2))).toBe(true);
      expect(await cleared.check(l, "N4", [], [], day(3))).toBe(true);
      expect(await cleared.levels(l)).toEqual([{ level: "N4", at: day(1).toISOString() }]);
    });

    it("never clears a level with no Grammar Point to clear", async () => {
      const cleared = await make();
      const l = learner();
      expect(await cleared.check(l, "N3", [], ids(2), day(0))).toBe(false);
      expect(await cleared.levels(l)).toEqual([]);
    });

    it("lists a Learner's cleared levels in level order, apart from other Learners'", async () => {
      const cleared = await make();
      const [l, other] = [learner(), learner()];
      const [a] = ids(1);
      await cleared.check(l, "N4", [a!], [a!], day(1));
      await cleared.check(l, "N5", [a!], [a!], day(2));
      await cleared.check(other, "N1", [a!], [a!], day(3));
      expect((await cleared.levels(l)).map((c) => c.level)).toEqual(["N5", "N4"]);
      expect((await cleared.levels(other)).map((c) => c.level)).toEqual(["N1"]);
    });
  });
};
