import { eq } from "drizzle-orm";
import type { DbOrTx } from "@ibbun/db";
import { learnerPath } from "../db/learning-path-tables.ts";
import { createLearningPathOver, type LearningPath, type LearningPathDeps, type LearnerPathStore } from "./learning-path.ts";

const postgresStore = (db: DbOrTx): LearnerPathStore => ({
  async get(learnerId, tx = db) {
    const [row] = await tx.select().from(learnerPath).where(eq(learnerPath.learnerId, learnerId));
    return row ? { seed: row.seed, activeLevels: row.activeLevels } : null;
  },
  async insert(learnerId, path, tx = db) {
    await tx
      .insert(learnerPath)
      .values({ learnerId, seed: path.seed, activeLevels: path.activeLevels })
      .onConflictDoNothing();
  },
  async setActiveLevels(learnerId, levels, tx = db) {
    await tx.update(learnerPath).set({ activeLevels: levels }).where(eq(learnerPath.learnerId, learnerId));
  },
});

export const createLearningPath = (db: DbOrTx, deps: Omit<LearningPathDeps, "store">): LearningPath =>
  createLearningPathOver({ ...deps, store: postgresStore(db) });
