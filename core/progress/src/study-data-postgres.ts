import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { transaction, type Db } from "@ibbun/db";
import { LearnerId } from "@ibbun/shared";
import * as t from "../db/progress-tables.ts";
import { parseStrict } from "./parse.ts";

export type StudyData = {
  learnerIds: () => Promise<LearnerId[]>;
  forget: (learnerId: LearnerId) => Promise<void>;
};

// why: DSQL refuses a transaction that changes more than 3,000 rows
const ROWS_AT_ONCE = 1_000;

type Owned = { table: PgTable & { learnerId: PgColumn }; key: PgColumn };

// why: text_reads comes before texts, because it references them
const OWNED: Owned[] = [
  { table: t.reviews, key: t.reviews.id },
  { table: t.lookups, key: t.lookups.id },
  { table: t.comprehensionMarks, key: t.comprehensionMarks.id },
  { table: t.learnBatches, key: t.learnBatches.id },
  { table: t.clearedLevels, key: t.clearedLevels.level },
  { table: t.textReads, key: t.textReads.textId },
  { table: t.texts, key: t.texts.id },
];

const forgetIn = async (db: Db, { table, key }: Owned, learnerId: LearnerId) => {
  const theirs = eq(table.learnerId, learnerId);
  const some = db.select({ key }).from(table).where(theirs).limit(ROWS_AT_ONCE);
  let deleted: number | null;
  do {
    deleted = (await transaction(db, (tx) => tx.delete(table).where(and(theirs, inArray(key, some))))).rowCount;
  } while (deleted === ROWS_AT_ONCE);
};

export const createStudyData = (db: Db): StudyData => ({
  async learnerIds() {
    const perTable = OWNED.map(({ table }) => sql`SELECT learner_id AS id FROM ${table}`);
    const { rows } = await db.execute<{ id: string }>(sql.join(perTable, sql` UNION `));
    return rows.map(({ id }) => parseStrict(LearnerId, id, "stored learner id"));
  },
  async forget(learnerId) {
    for (const owned of OWNED) await forgetIn(db, owned, learnerId);
  },
});
