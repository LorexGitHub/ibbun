import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { LearnerId } from "@ibbun/shared";
import { lookups } from "../db/progress-tables.ts";
import { parseStrict } from "./parse.ts";
import { createLookupsOver, NewLookup, type Lookup, type Lookups } from "./lookups.ts";

const toLookup = (row: typeof lookups.$inferSelect): Lookup => ({
  ...parseStrict(NewLookup, {
    learnerId: parseStrict(LearnerId, row.learnerId, "stored learner id"),
    kind: row.kind,
    targetId: row.targetId,
    passageId: row.passageId,
    at: row.at.toISOString(),
  }, "stored lookup"),
  id: row.id,
});

export const createLookups = (db: Db): Lookups =>
  createLookupsOver(
    {
      async append({ id, learnerId, kind, targetId, passageId, at }, tx: DbOrTx = db) {
        await tx.insert(lookups).values({ id, learnerId, kind, targetId, passageId, at: new Date(at) });
      },
      async read(learnerId, tx: DbOrTx = db) {
        const rows = await tx.select().from(lookups).where(eq(lookups.learnerId, learnerId)).orderBy(asc(lookups.at), asc(lookups.seq));
        return rows.map(toLookup);
      },
    },
    randomUUID,
  );
