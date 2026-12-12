import { eq } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { JlptLevel, JLPT_LEVELS } from "@ibbun/shared";
import { clearedLevels } from "../db/progress-tables.ts";
import { parseStrict } from "./parse.ts";
import { createClearedLevelsOver, type ClearedLevels } from "./cleared-levels.ts";

export const createClearedLevels = (db: Db): ClearedLevels =>
  createClearedLevelsOver({
    async insert(learnerId, level, at, tx: DbOrTx = db) {
      await tx.insert(clearedLevels).values({ learnerId, level, at }).onConflictDoNothing();
    },
    async read(learnerId, tx: DbOrTx = db) {
      const rows = await tx.select().from(clearedLevels).where(eq(clearedLevels.learnerId, learnerId));
      return rows
        .map((r) => ({ level: parseStrict(JlptLevel, r.level, "stored level"), at: r.at.toISOString() }))
        .sort((a, b) => JLPT_LEVELS.indexOf(a.level) - JLPT_LEVELS.indexOf(b.level));
    },
  });
