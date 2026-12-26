import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import type { LearnBatches } from "../learn-batches.ts";
import { parseStrict } from "../parse.ts";

const learner = () => parseStrict(LearnerId, randomUUID(), "id");
const points = (n: number) => Array.from({ length: n }, () => parseStrict(StudyItemId, randomUUID(), "id"));
const hour = (n: number) => new Date(Date.parse("2026-11-01T00:00:00.000Z") + n * 3_600_000).toISOString();

export const learnBatchesContract = (make: () => Promise<LearnBatches>) => {
  const sets = async (batches: LearnBatches, learnerId: LearnerId) => (await batches.untriggered(learnerId)).map((b) => b.studyItemIds);

  describe("Learn batches", () => {
    it("reads back a Learner's own batches, oldest first, with their points in the order learned", async () => {
      const batches = await make();
      const [l, first, second] = [learner(), points(3), points(2)];
      await batches.complete({ learnerId: l, studyItemIds: second, at: hour(1) });
      await batches.complete({ learnerId: l, studyItemIds: first, at: "2026-11-01T09:00:00+09:00" });
      await batches.complete({ learnerId: learner(), studyItemIds: points(1), at: hour(0) });
      expect(await sets(batches, l)).toEqual([first, second]);
      expect((await batches.untriggered(l)).map((b) => [b.at, b.triggeredAt])).toEqual([[hour(0), null], [hour(1), null]]);
    });

    it("starts the count again after a trigger, and leaves the others waiting", async () => {
      const batches = await make();
      const [l, other, first, second] = [learner(), learner(), points(3), points(3)];
      await batches.complete({ learnerId: l, studyItemIds: first, at: hour(0) });
      const ids = (await batches.untriggered(l)).map((b) => b.id);
      await batches.complete({ learnerId: l, studyItemIds: second, at: hour(1) });
      await batches.trigger(other, ids, new Date(hour(2)));
      expect(await sets(batches, l)).toEqual([first, second]);
      await batches.trigger(l, ids, new Date(hour(2)));
      expect(await sets(batches, l)).toEqual([second]);
    });

    it("counts a quiz that is sent again once, even when it triggered", async () => {
      const batches = await make();
      const [l, ids] = [learner(), points(3)];
      await batches.complete({ learnerId: l, studyItemIds: ids, at: hour(0) });
      await batches.complete({ learnerId: l, studyItemIds: [...ids].reverse(), at: hour(1) });
      expect(await sets(batches, l)).toEqual([ids]);
      await batches.trigger(l, (await batches.untriggered(l)).map((b) => b.id), new Date(hour(2)));
      await batches.complete({ learnerId: l, studyItemIds: ids, at: hour(3) });
      expect(await sets(batches, l)).toEqual([]);
      await batches.complete({ learnerId: l, studyItemIds: ids.slice(1), at: hour(4) });
      expect(await sets(batches, l)).toEqual([ids.slice(1)]);
    });

    it("compares a quiz with the last batch only, so points learned again later count", async () => {
      const batches = await make();
      const [l, first, second] = [learner(), points(2), points(2)];
      for (const [i, studyItemIds] of [first, second, second, first].entries()) await batches.complete({ learnerId: l, studyItemIds, at: hour(i) });
      expect(await sets(batches, l)).toEqual([first, second, first]);
    });

    it("rejects a batch that is empty, repeats a point, is too big, has no offset or an unknown key", async () => {
      const batches = await make();
      const [l, [id]] = [learner(), points(1)];
      const good = { learnerId: l, studyItemIds: [id!], at: hour(0) };
      for (const change of [{ studyItemIds: [] }, { studyItemIds: [id, id] }, { studyItemIds: points(101) }, { at: "2026-11-01T00:00:00" }, { extra: 1 }])
        await expect(batches.complete({ ...good, ...change } as never)).rejects.toThrow("learn batch");
      expect(await batches.untriggered(l)).toEqual([]);
    });

    it("rejects a trigger of no batches or of an id that is not one", async () => {
      const batches = await make();
      await expect(batches.trigger(learner(), [], new Date())).rejects.toThrow("batchIds");
      await expect(batches.trigger(learner(), ["nope"], new Date())).rejects.toThrow("batchIds");
    });
  });
};
