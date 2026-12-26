import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { learnBatches } from "../db/progress-tables.ts";
import { createLearnBatchesOver, NewLearnBatch, type LearnBatch, type LearnBatches } from "./learn-batches.ts";
import { parseStrict } from "./parse.ts";

const toBatch = ({ id, learnerId, studyItemIds, at, triggeredAt }: typeof learnBatches.$inferSelect): LearnBatch => ({
  ...parseStrict(NewLearnBatch, { learnerId, studyItemIds, at: at.toISOString() }, "stored learn batch"),
  id,
  triggeredAt: triggeredAt === null ? null : triggeredAt.toISOString(),
});

export const createLearnBatches = (db: Db): LearnBatches =>
  createLearnBatchesOver(
    {
      async append({ id, learnerId, studyItemIds, at }, tx: DbOrTx = db) {
        await tx.insert(learnBatches).values({ id, learnerId, studyItemIds, at: new Date(at) });
      },
      async read(learnerId, tx: DbOrTx = db) {
        const rows = await tx.select().from(learnBatches).where(eq(learnBatches.learnerId, learnerId)).orderBy(asc(learnBatches.at), asc(learnBatches.seq));
        return rows.map(toBatch);
      },
      async trigger(learnerId, batchIds, at, tx: DbOrTx = db) {
        await tx
          .update(learnBatches)
          .set({ triggeredAt: at })
          .where(and(eq(learnBatches.learnerId, learnerId), inArray(learnBatches.id, batchIds), isNull(learnBatches.triggeredAt)));
      },
    },
    randomUUID,
  );
