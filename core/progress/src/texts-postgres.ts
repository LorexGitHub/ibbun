import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import type { Db, DbOrTx } from "@ibbun/db";
import { textReads, texts } from "../db/progress-tables.ts";
import { z } from "zod";
import { Confidence } from "./confidence.ts";
import { parseStrict } from "./parse.ts";
import { createTextsOver, NewText, type BatchText, type Text, type Texts } from "./texts.ts";

const Detail = z.record(z.string(), z.unknown());

const toText = (row: typeof texts.$inferSelect): Text => {
  const parsed = parseStrict(NewText, { ...parseStrict(Detail, row.detail, "stored text detail"), kind: row.kind, learnerId: row.learnerId, level: row.level, passageId: row.passageId, at: row.at.toISOString() }, "stored text");
  if (parsed.kind === "practice") return { ...parsed, id: row.id };
  return { ...parsed, id: row.id, confidence: parseStrict(Confidence.nullable(), row.confidence, "stored confidence") };
};

export const createTexts = (db: Db): Texts =>
  createTextsOver(
    {
      async append(text, tx: DbOrTx = db) {
        const { id, kind, learnerId, level, passageId, at, ...rest } = text;
        const { confidence: _, ...detail } = { confidence: null, ...rest };
        await tx.insert(texts).values({ id, kind, learnerId, level, passageId, at: new Date(at), detail });
      },
      async setConfidenceOnce(textId, confidence, tx: DbOrTx = db) {
        const set = await tx
          .update(texts)
          .set({ confidence })
          .where(and(eq(texts.id, textId), eq(texts.kind, "batch"), isNull(texts.confidence)))
          .returning({ id: texts.id });
        return set.length === 1;
      },
      async read(learnerId, kind, tx: DbOrTx = db) {
        const rows = await tx
          .select()
          .from(texts)
          .where(and(eq(texts.learnerId, learnerId), eq(texts.kind, kind)))
          .orderBy(asc(texts.at), asc(texts.seq));
        return rows.map(toText);
      },
      async batchSince(since, tx: DbOrTx = db) {
        const rows = await tx
          .select()
          .from(texts)
          .where(and(eq(texts.kind, "batch"), gte(texts.at, since)))
          .orderBy(asc(texts.at), asc(texts.seq));
        return rows.map(toText).filter((t): t is BatchText => t.kind === "batch");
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
