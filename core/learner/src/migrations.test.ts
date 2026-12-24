import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { collectMigrations, createDb, migrate } from "@ibbun/db";
import { startTestPostgres } from "@ibbun/db/testing";
import { LearnerId } from "@ibbun/shared";
import { createLearners } from "./learners.ts";
import { parseOrThrow } from "./parse.ts";

it("gives a Learner who saved preferences before batchTextEvery a Batch Text every 3 batches, and refuses other values", async () => {
  const pg = await startTestPostgres();
  const db = createDb(pg.url, { max: 1 });
  try {
    const all = await collectMigrations([resolve(import.meta.dirname, "..")]);
    const batchTextEvery = all.findIndex((m) => m.id.includes("batch_text_every"));
    expect(batchTextEvery).toBeGreaterThan(0);
    await migrate(db.$client, all.slice(0, batchTextEvery));
    const added = await db.execute(sql`INSERT INTO learner.learners (email) VALUES ('early@x.test') RETURNING id`);
    const id = parseOrThrow(LearnerId, added.rows[0]?.id);
    await db.execute(sql`INSERT INTO learner.preferences (learner_id, furigana, convert_romaji, explanations, batch_size) VALUES (${id}, 'off', false, 'both', 8)`);

    await migrate(db.$client, all);

    expect(await createLearners(db).preferences(id)).toEqual({ furigana: "off", convertRomaji: false, explanations: "both", batchSize: 8, batchTextEvery: 3 });
    await expect(db.execute(sql`UPDATE learner.preferences SET batch_text_every = 4`)).rejects.toThrow();
  } finally {
    await db.$client.end();
    await pg.stop();
  }
}, 60_000);
