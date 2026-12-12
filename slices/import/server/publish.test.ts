import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateContentGraph, n5Fixture, seedContentGraph } from "@ibbun/content-graph/testing";
import { createDb, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { required } from "../sources/grammar-seed/connect.ts";
import { copyContent } from "./publish.ts";

describe("publishing local content to a stage", () => {
  let sourcePg: TestPostgres, targetPg: TestPostgres;
  let source: Db, target: Db;
  beforeAll(async () => {
    [sourcePg, targetPg] = await Promise.all([startTestPostgres(), startTestPostgres()]);
    source = createDb(sourcePg.url, { max: 1, iamRegion: "" });
    target = createDb(targetPg.url, { max: 1, iamRegion: "" });
    await Promise.all([migrateContentGraph(source), migrateContentGraph(target)]);
    await seedContentGraph(source, n5Fixture().graph);
  });
  afterAll(async () => {
    await Promise.all([source.$client.end(), target.$client.end()]);
    await Promise.all([sourcePg.stop(), targetPg.stop()]);
  });

  const count = async (db: Db, sql: string) => Number((await db.$client.query(sql)).rows[0].n);

  it("copies approved records and leaves drafts behind", async () => {
    const report = await copyContent(source.$client, target.$client);
    expect(report.tables.reduce((n, t) => n + t.changed, 0)).toBeGreaterThan(0);
    const items = "SELECT count(*) AS n FROM content_graph.study_item";
    expect(await count(target, `${items} WHERE approval = 'approved' AND NOT retired`)).toBeGreaterThan(0);
    expect(await count(target, `${items} WHERE approval <> 'approved' OR retired`)).toBe(0);
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.sentence WHERE approval <> 'approved'")).toBe(0);
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.override")).toBe(0);
  });

  it("changes nothing on a second run, and picks up an edit on the third", async () => {
    const again = await copyContent(source.$client, target.$client);
    expect(again.tables.filter((t) => t.changed > 0)).toEqual([]);
    const live = (table: string) => count(source, `SELECT count(*) AS n FROM content_graph.${table} WHERE approval = 'approved' AND NOT retired`);
    expect(again.tables.find((t) => t.table === "sentence")).toMatchObject({ read: await live("sentence"), copied: await live("sentence"), changed: 0 });
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.example")).toBe(await live("example"));
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.example WHERE target_sense_id IS NULL")).toBeGreaterThan(0);

    await source.$client.query("UPDATE content_graph.sentence SET translation_en = 'edited' WHERE approval = 'approved' AND translation_en IS NOT NULL");
    const edited = await copyContent(source.$client, target.$client);
    expect(edited.tables.filter((t) => t.changed > 0).map((t) => t.table)).toEqual(["sentence"]);
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.sentence WHERE translation_en = 'edited'")).toBeGreaterThan(0);
  });

  it("names the missing setting", () => {
    expect(required({ A: "1" }, "A")).toBe("1");
    expect(() => required({}, "TARGET_DATABASE_URL")).toThrow("TARGET_DATABASE_URL is not set");
  });
});
