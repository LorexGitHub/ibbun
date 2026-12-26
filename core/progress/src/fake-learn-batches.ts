import { randomUUID } from "node:crypto";
import { createLearnBatchesOver, type LearnBatch, type LearnBatches } from "./learn-batches.ts";

export const createFakeLearnBatches = (): LearnBatches => {
  const all: LearnBatch[] = [];
  return createLearnBatchesOver(
    {
      async append(batch) {
        all.push(structuredClone(batch));
      },
      async read(learnerId) {
        const mine = all.filter((b) => b.learnerId === learnerId);
        return structuredClone(mine.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
      },
      async trigger(learnerId, batchIds, at) {
        for (const batch of all) {
          if (batch.learnerId === learnerId && batchIds.includes(batch.id) && batch.triggeredAt === null) batch.triggeredAt = at.toISOString();
        }
      },
    },
    randomUUID,
  );
};
