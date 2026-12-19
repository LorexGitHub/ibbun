import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { comprehensionMarks } from "../db/progress-tables.ts";
import { parseStrict } from "./parse.ts";
import { createComprehensionMarksOver, NewComprehensionMark, type ComprehensionMark, type ComprehensionMarks } from "./comprehension-marks.ts";

const toMark = ({ id, seq: _, at, ...row }: typeof comprehensionMarks.$inferSelect): ComprehensionMark => ({
  ...parseStrict(NewComprehensionMark, { ...row, at: at.toISOString() }, "stored comprehension mark"),
  id,
});

export const createComprehensionMarks = (db: Db): ComprehensionMarks =>
  createComprehensionMarksOver(
    {
      async append({ at, ...mark }, tx: DbOrTx = db) {
        await tx.insert(comprehensionMarks).values({ ...mark, at: new Date(at) });
      },
      async read(learnerId, batchTextId, tx: DbOrTx = db) {
        const rows = await tx
          .select()
          .from(comprehensionMarks)
          .where(and(eq(comprehensionMarks.learnerId, learnerId), eq(comprehensionMarks.batchTextId, batchTextId)))
          .orderBy(asc(comprehensionMarks.at), asc(comprehensionMarks.seq));
        return rows.map(toMark);
      },
    },
    randomUUID,
  );
