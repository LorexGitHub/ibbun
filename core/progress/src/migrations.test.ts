import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { collectMigrations, createDb, migrate } from "@ibbun/db";
import { startTestPostgres } from "@ibbun/db/testing";

const insertReview = (id: string, item: string, kind: string) =>
  sql`INSERT INTO progress.reviews (id, learner_id, study_item_id, kind, passed, at) VALUES (${id}, ${randomUUID()}, ${item}, ${kind}, true, now())`;

describe("the grammar-only migration", () => {
  it("deletes the Reviews of Kanji, Words and Listening Clips and every lookup Review, and keeps the rest", async () => {
    const pg = await startTestPostgres();
    const db = createDb(pg.url, { max: 1 });
    try {
      const all = await collectMigrations([resolve(import.meta.dirname, "..")]);
      const grammarOnly = all.findIndex((m) => m.id.includes("grammar_only"));
      expect(grammarOnly).toBeGreaterThan(1);
      await db.execute(sql`CREATE SCHEMA content_graph`);
      await db.execute(sql`CREATE TABLE content_graph.study_item (id uuid PRIMARY KEY, type text NOT NULL)`);
      await migrate(db.$client, all.slice(0, grammarOnly));

      const [grammar, kanji, word, clip] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
      for (const [id, type] of [[grammar, "grammar_point"], [kanji, "kanji"], [word, "word"], [clip, "listening_clip"]])
        await db.execute(sql`INSERT INTO content_graph.study_item (id, type) VALUES (${id}, ${type})`);
      const kept = [randomUUID(), randomUUID()];
      await db.execute(insertReview(kept[0]!, grammar, "learn"));
      await db.execute(insertReview(kept[1]!, grammar, "srs"));
      await db.execute(insertReview(randomUUID(), grammar, "lookup"));
      for (const item of [kanji, word, clip]) await db.execute(insertReview(randomUUID(), item, "srs"));
      await db.execute(sql`INSERT INTO progress.texts (id, kind, learner_id, level, passage_id, at, detail) VALUES
        (${randomUUID()}, 'practice', ${randomUUID()}, 'N5', ${randomUUID()}, now(), '{"form":"dialogue"}'),
        (${kept[0]}::uuid, 'practice', ${randomUUID()}, 'N5', ${randomUUID()}, now(), '{"form":"passage"}')`);

      await migrate(db.$client, all);

      const reviews = await db.execute(sql`SELECT id FROM progress.reviews ORDER BY seq`);
      expect(reviews.rows.map((r) => r.id)).toEqual(kept);
      const texts = await db.execute(sql`SELECT id FROM progress.texts`);
      expect(texts.rows.map((r) => r.id)).toEqual([kept[0]]);
      await expect(db.execute(sql`UPDATE progress.reviews SET passed = false`)).rejects.toThrow();
      await expect(db.execute(insertReview(randomUUID(), grammar, "lookup"))).rejects.toThrow();
    } finally {
      await db.$client.end();
      await pg.stop();
    }
  }, 60_000);

  it("runs on a database with no Content Graph, which has no Kanji, Words or Listening Clips to delete", async () => {
    const pg = await startTestPostgres();
    const db = createDb(pg.url, { max: 1 });
    try {
      await migrate(db.$client, await collectMigrations([resolve(import.meta.dirname, "..")]));
    } finally {
      await db.$client.end();
      await pg.stop();
    }
  }, 60_000);
});
