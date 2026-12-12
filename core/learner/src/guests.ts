import { and, eq, lt } from "drizzle-orm";
import type { DbOrTx } from "@ibbun/db";
import { LearnerId } from "@ibbun/shared";
import * as t from "../db/learner-tables.ts";
import { parseOrThrow } from "./parse.ts";

export const GUEST_MAX_AGE_HOURS = 24;

export const purgeGuests = async (db: DbOrTx, now: Date): Promise<LearnerId[]> => {
  const cutoff = new Date(now.getTime() - GUEST_MAX_AGE_HOURS * 3600_000);
  const rows = await db
    .delete(t.learners)
    .where(and(eq(t.learners.isAnonymous, true), lt(t.learners.createdAt, cutoff)))
    .returning({ id: t.learners.id });
  return rows.map((r) => parseOrThrow(LearnerId, r.id));
};
