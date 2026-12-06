import { eq } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { JlptLevel, JLPT_LEVELS } from "@ibbun/shared";
import { clearedLevels } from "../db/progress-tables.ts";
import { createClearedLevelsOver, type ClearedLevels } from "./cleared-levels.ts";

/** ClearedLevels backed by the `progress` schema. */
export const createClearedLevels = (db: Db): ClearedLevels =>
  createClearedLevelsOver({
    async insert(learnerId, level, at, tx: DbOrTx = db) {
      await tx.insert(clearedLevels).values({ learnerId, level, at }).onConflictDoNothing();
    },
    async read(learnerId, tx: DbOrTx = db) {
      const rows = await tx.select().from(clearedLevels).where(eq(clearedLevels.learnerId, learnerId));
      return rows
        .map((r) => ({ level: JlptLevel.parse(r.level), at: r.at.toISOString() }))
        .sort((a, b) => JLPT_LEVELS.indexOf(a.level) - JLPT_LEVELS.indexOf(b.level));
    },
  });
