import { resolve } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { migrateContentGraph, n5Fixture, seedContentGraph } from "@ibbun/content-graph/testing";
import { collectMigrations, createDb, type Db, type Migration } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { required } from "../sources/grammar-seed/connect.ts";
import { publishContent } from "./publish.ts";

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
    const report = await publishContent(source.$client, target.$client, []);
    expect(report.tables.reduce((n, t) => n + t.changed, 0)).toBeGreaterThan(0);
    const items = "SELECT count(*) AS n FROM content_graph.study_item";
    expect(await count(target, `${items} WHERE approval = 'approved' AND NOT retired`)).toBeGreaterThan(0);
    expect(await count(target, `${items} WHERE approval <> 'approved' OR retired`)).toBe(0);
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.sentence WHERE approval <> 'approved'")).toBe(0);
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.override")).toBe(0);
  });

  it("changes nothing on a second run, and picks up an edit on the third", async () => {
    const again = await publishContent(source.$client, target.$client, []);
    expect(again.tables.filter((t) => t.changed > 0)).toEqual([]);
    const live = (table: string) => count(source, `SELECT count(*) AS n FROM content_graph.${table} WHERE approval = 'approved' AND NOT retired`);
    expect(again.tables.find((t) => t.table === "sentence")).toMatchObject({ read: await live("sentence"), copied: await live("sentence"), changed: 0 });
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.example")).toBe(await live("example"));
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.example WHERE target_sense_id IS NULL")).toBeGreaterThan(0);

    await source.$client.query("UPDATE content_graph.sentence SET translation_en = 'edited' WHERE approval = 'approved' AND translation_en IS NOT NULL");
    const edited = await publishContent(source.$client, target.$client, []);
    expect(edited.tables.filter((t) => t.changed > 0).map((t) => t.table)).toEqual(["sentence"]);
    expect(await count(target, "SELECT count(*) AS n FROM content_graph.sentence WHERE translation_en = 'edited'")).toBeGreaterThan(0);
  });

  it("names the missing setting", () => {
    expect(required({ A: "1" }, "A")).toBe("1");
    expect(() => required({}, "TARGET_DATABASE_URL")).toThrow("TARGET_DATABASE_URL is not set");
  });
});

describe("publishing to a target that was filled by its own import", () => {
  const LOCAL = "00000000-0000-4000-8000-000000000001";
  const ONLINE = "00000000-0000-4000-8000-000000000002";
  let sourcePg: TestPostgres, targetPg: TestPostgres;
  let source: Db, target: Db;
  let migrations: Migration[];
  beforeAll(async () => {
    [sourcePg, targetPg] = await Promise.all([startTestPostgres(), startTestPostgres()]);
    source = createDb(sourcePg.url, { max: 1, iamRegion: "" });
    target = createDb(targetPg.url, { max: 1, iamRegion: "" });
    migrations = await collectMigrations([resolve(import.meta.dirname, "../../../core/content-graph")]);
    await Promise.all([migrateContentGraph(source), migrateContentGraph(target)]);
    await seedContentGraph(source, n5Fixture().graph);
  });
  afterEach(async () => {
    await source.$client.query("TRUNCATE content_graph.source_key, content_graph.kanji");
    await target.$client.query("TRUNCATE content_graph.source_key, content_graph.kanji, content_graph.provenance CASCADE");
  });
  afterAll(async () => {
    await Promise.all([source.$client.end(), target.$client.end()]);
    await Promise.all([sourcePg.stop(), targetPg.stop()]);
  });

  const key = (db: Db, upstreamKey: string, id: string) =>
    db.$client.query("INSERT INTO content_graph.source_key (dataset, upstream_key, record_id) VALUES ('hanabira', $1, $2)", [upstreamKey, id]);
  const kanji = (db: Db, id: string) => db.$client.query("INSERT INTO content_graph.kanji (id, literal) VALUES ($1, '龘')", [id]);
  const publish = (extra: Migration[] = []) => publishContent(source.$client, target.$client, [...migrations, ...extra]);
  const later: Migration = { id: "content-graph/later", schema: "content_graph", timestamp: "20990101000000", sql: "CREATE TABLE content_graph.later (id uuid PRIMARY KEY);" };
  const expectUntouched = async () => {
    const { rows } = await target.$client.query("SELECT to_regclass('content_graph.later') AS later, (SELECT count(*)::int FROM content_graph.study_item) AS items");
    expect(rows).toEqual([{ later: null, items: 0 }]);
  };

  it("refuses the same source key under another id, before it migrates or writes", async () => {
    await key(source, "N5:0", LOCAL);
    await key(target, "N5:0", ONLINE);
    await expect(publish([later])).rejects.toThrow(/hanabira:N5:0.*Nothing was written/);
    await expectUntouched();
  });

  it("refuses the same Kanji under another id, when the target has no source keys", async () => {
    await kanji(source, LOCAL);
    await kanji(target, ONLINE);
    await expect(publish([later])).rejects.toThrow(/龘.*Nothing was written/);
    await expectUntouched();
  });

  it("finds a clash behind the first page of source keys", async () => {
    await source.$client.query("INSERT INTO content_graph.source_key SELECT 'hanabira', 'A' || n, $1 FROM generate_series(1, 500) n", [LOCAL]);
    await key(source, "Z", LOCAL);
    await key(target, "Z", ONLINE);
    await expect(publish()).rejects.toThrow("hanabira:Z");
  });

  it("publishes to a target with the same ids, or with source keys the local database does not have", async () => {
    for (const db of [source, target]) {
      await key(db, "N5:0", LOCAL);
      await kanji(db, LOCAL);
    }
    await key(target, "N5:1", ONLINE);
    expect((await publish()).tables.find((t) => t.table === "study_item")!.changed).toBeGreaterThan(0);
  });

  it("migrates and fills an empty target", async () => {
    const emptyPg = await startTestPostgres();
    const empty = createDb(emptyPg.url, { max: 1, iamRegion: "" });
    try {
      const report = await publishContent(source.$client, empty.$client, [...migrations, later]);
      expect(report.migrated).toContain("content-graph/later");
      expect(report.tables.find((t) => t.table === "study_item")!.changed).toBeGreaterThan(0);
    } finally {
      await empty.$client.end();
      await emptyPg.stop();
    }
  });
});
