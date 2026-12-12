import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { textReads, texts } from "../db/progress-tables.ts";
import { z } from "zod";
import { parseStrict } from "./parse.ts";
import { createTextsOver, NewText, type Text, type Texts } from "./texts.ts";

const Detail = z.record(z.string(), z.unknown());

const toText = (row: typeof texts.$inferSelect): Text => ({
  ...parseStrict(NewText, { ...parseStrict(Detail, row.detail, "stored text detail"), kind: row.kind, learnerId: row.learnerId, level: row.level, passageId: row.passageId, at: row.at.toISOString() }, "stored text"),
  id: row.id,
});

export const createTexts = (db: Db): Texts =>
  createTextsOver(
    {
      async append({ id, kind, learnerId, level, passageId, at, ...detail }, tx: DbOrTx = db) {
        await tx.insert(texts).values({ id, kind, learnerId, level, passageId, at: new Date(at), detail });
      },
      async read(learnerId, kind, tx: DbOrTx = db) {
        const rows = await tx
          .select()
          .from(texts)
          .where(and(eq(texts.learnerId, learnerId), eq(texts.kind, kind)))
          .orderBy(asc(texts.at), asc(texts.seq));
        return rows.map(toText);
      },
      async markRead(learnerId, textId, at, tx: DbOrTx = db) {
        await tx.insert(textReads).values({ textId, learnerId, at }).onConflictDoNothing();
      },
      async reads(learnerId, tx: DbOrTx = db) {
        const rows = await tx.select().from(textReads).where(eq(textReads.learnerId, learnerId));
        return new Map(rows.map((r) => [r.textId, r.at.toISOString()]));
      },
    },
    randomUUID,
  );
