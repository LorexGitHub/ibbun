import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { LearnerId, StudyItemId, Timestamp } from "@ibbun/shared";
import { Instant, parseStrict, RowId } from "./parse.ts";

const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;

export const NewLearnBatch = z.strictObject({
  learnerId: LearnerId,
  studyItemIds: z.array(StudyItemId).min(1).max(100).refine(unique, "a Study Item was listed twice"),
  at: Timestamp,
});
export type NewLearnBatch = z.input<typeof NewLearnBatch>;
export type LearnBatch = z.output<typeof NewLearnBatch> & { id: string; triggeredAt: string | null };

export type LearnBatches = {
  complete(batch: NewLearnBatch, tx?: DbOrTx): Promise<void>;
  untriggered(learnerId: LearnerId, tx?: DbOrTx): Promise<LearnBatch[]>;
  trigger(learnerId: LearnerId, batchIds: string[], at: Date, tx?: DbOrTx): Promise<void>;
};

export type LearnBatchStore = {
  append(batch: LearnBatch, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, tx?: DbOrTx): Promise<LearnBatch[]>;
  trigger(learnerId: LearnerId, batchIds: string[], at: Date, tx?: DbOrTx): Promise<void>;
};

const samePoints = (a: readonly string[], b: readonly string[]) => a.length === b.length && new Set([...a, ...b]).size === a.length;

export const createLearnBatchesOver = (store: LearnBatchStore, newId: () => string): LearnBatches => ({
  async complete(input, tx) {
    const parsed = parseStrict(NewLearnBatch, input, "learn batch");
    const last = (await store.read(parsed.learnerId, tx)).at(-1);
    // why: a quiz sent again after a lost answer is the same batch
    if (last && samePoints(last.studyItemIds, parsed.studyItemIds)) return;
    await store.append({ ...parsed, at: new Date(parsed.at).toISOString(), id: newId(), triggeredAt: null }, tx);
  },
  untriggered: async (learnerId, tx) => (await store.read(learnerId, tx)).filter((b) => b.triggeredAt === null),
  async trigger(learnerId, batchIds, at, tx) {
    await store.trigger(learnerId, parseStrict(z.array(RowId).min(1), batchIds, "batchIds"), parseStrict(Instant, at, "at"), tx);
  },
});
