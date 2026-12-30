import { join } from "node:path";
import { collectMigrations, createDb, migrate, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let postgres: TestPostgres;
let db: Db;

beforeAll(async () => {
  postgres = await startTestPostgres();
  db = createDb(postgres.url, { max: 1 });
  await migrate(db.$client, await collectMigrations([join(import.meta.dirname, "..")]));
});

afterAll(async () => {
  await db?.$client.end();
  await postgres?.stop();
});

describe("finding a word by its text", () => {
  it.each(["word_form", "word_reading"])("reads an index of %s, not the whole dictionary", async (table) => {
    await db.$client.query("SET enable_seqscan = off");
    const { rows } = await db.$client.query(`EXPLAIN SELECT * FROM content_graph.${table} WHERE text = '店'`);
    expect(JSON.stringify(rows)).toContain(`${table}_text`);
  });
});
