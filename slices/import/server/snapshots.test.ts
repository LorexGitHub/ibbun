import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectMigrations, createDb, migrate, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { postgresSnapshots, steps } from "./snapshots.ts";

const MIB_4 = 4 * 1024 * 1024;
const ofBytes = (bytes: number) => "x".repeat(bytes - 2);
const sizes = (items: unknown[]) => steps(items).map((step) => step.length);

describe("a snapshot's steps", () => {
  it("hold at most 1,000 records", () => {
    expect(sizes(Array.from({ length: 2001 }, () => 1))).toEqual([1000, 1000, 1]);
    expect(sizes([])).toEqual([]);
  });

  it("hold at most 4 MiB, a larger record alone", () => {
    const half = ofBytes(MIB_4 / 2);
    expect(sizes([half, half, half])).toEqual([2, 1]);
    expect(sizes([half, ofBytes(MIB_4 / 2 + 1)])).toEqual([1, 1]);
    expect(sizes([ofBytes(MIB_4 + 1), 1])).toEqual([1, 1]);
  });
});

describe("the latest snapshot", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
    await migrate(db.$client, await collectMigrations([resolve(import.meta.dirname, "..")]));
  }, 120_000);
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });

  it("is none until something was kept, and may hold no record", async () => {
    const snapshots = postgresSnapshots(db);
    expect(await snapshots.latest("tanos")).toBeNull();
    await snapshots.apply("tanos", "v1", { upserts: [], deletes: [] });
    expect(await snapshots.latest("tanos")).toEqual({ upstreamVersion: "v1", records: [] });
  });
});
