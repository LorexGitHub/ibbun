import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthoring, type Row } from "@ibbun/content-graph/authoring";
import { migrateContentGraph } from "@ibbun/content-graph/testing";
import { collectMigrations, createDb, migrate, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { holdImport, type ImportContent } from "./held-content.ts";
import { HoldLost } from "./hold.ts";

const word = { key: "1", forms: ["食べる"], readings: [{ text: "たべる", pitchAccent: null }], senses: [{ partsOfSpeech: ["v1"], glosses: ["to eat"] }], priorityTags: [], usuallyKana: false };
const VERSION = { upstreamVersion: "v1", checksum: "c" };

const provenance = (): Row<"provenance"> => ({ id: randomUUID(), source: { kind: "derived", process: "test", version: "1" }, licence: "edrdg", author: null, sourceUrl: null, inputs: [] });

describe("content written under the Import Hold", () => {
  let pg: TestPostgres;
  let db: Db;
  let lost: ImportContent;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
    await migrateContentGraph(db);
    await migrate(db.$client, await collectMigrations([resolve(import.meta.dirname, "..")]));
    lost = await holdImport(db, "test", async (content) => content);
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });

  it("applies a dataset, keeps its snapshot and rebuilds the levels while the hold is ours", async () => {
    await holdImport(db, "test", async ({ authoring, snapshots, levels, transact }) => {
      const { importRunId } = await authoring.applySnapshot("jmdict", VERSION, [word]);
      await snapshots.apply("jmdict", "v1", { upserts: [word], deletes: [] });
      await snapshots.saveDiff(importRunId, { added: ["1"], changed: [], gone: [] });
      expect(await authoring.rows("word")).toHaveLength(1);
      expect(await snapshots.version("jmdict")).toBe("v1");
      expect((await snapshots.latest("jmdict"))?.records).toEqual([word]);
      expect((await snapshots.diffs([importRunId])).get(importRunId)).toEqual({ added: 1, changed: 0, gone: 0 });
      expect((await levels.rebuild()).full).toBe(true);
      expect(await transact((auth) => auth.rows("word"))).toHaveLength(1);
    });
  });

  it("records a run that the circuit breaker held", async () => {
    await holdImport(db, "test", async ({ authoring }) => {
      const report = await authoring.applySnapshot("jmdict", { upstreamVersion: "v2", checksum: "c" }, []);
      expect(report.status).toBe("breaker tripped");
      expect(await authoring.rows("importRun", { status: "breaker tripped" })).toHaveLength(1);
      expect(await authoring.rows("word", { retired: false })).toHaveLength(1);
    });
  });

  it("names this machine to a second import", async () => {
    await expect(holdImport(db, "pnpm content:import", () => holdImport(db, "test", async () => {}))).rejects.toThrow(`pnpm content:import is already running on ${hostname()}`);
  });

  it.each<[string, (content: ImportContent) => Promise<unknown>]>([
    ["insert", (c) => c.authoring.insert("provenance", [provenance()])],
    ["update", (c) => c.authoring.update("word", { id: randomUUID() }, { usuallyKana: true }, 1)],
    ["decide", (c) => c.authoring.decide({ recordTable: "word", recordId: randomUUID(), expectedVersion: 1, outcome: "approved", decider: { kind: "supervisor" } })],
    ["requestGeneration", (c) => c.authoring.requestGeneration({ targetId: randomUUID(), kind: "examples", reason: "test" })],
    ["enqueue", (c) => c.authoring.enqueue({ reason: "suspended" })],
    ["removeDerivedLinks", (c) => c.authoring.removeDerivedLinks("sentenceUsesWord", [])],
    ["applySnapshot", (c) => c.authoring.applySnapshot("jmdict", { upstreamVersion: "v3", checksum: "c" }, [word])],
    ["transact", (c) => c.transact((auth) => auth.insert("provenance", [provenance()]))],
    ["snapshots.apply", (c) => c.snapshots.apply("jmdict", "v3", { upserts: [], deletes: ["1"] })],
    ["snapshots.saveDiff", (c) => c.snapshots.saveDiff(randomUUID(), { added: [], changed: [], gone: [] })],
    ["levels.rebuild", (c) => c.levels.rebuild()],
  ])("refuses %s once the hold is gone, and changes nothing", async (_name, write) => {
    const auth = createAuthoring(db);
    const state = async () => ({
      provenance: await auth.rows("provenance"),
      word: await auth.rows("word"),
      decisions: await auth.rows("approvalDecision"),
      requests: await auth.rows("generationRequest"),
      queue: await auth.rows("queueEntry"),
      runs: await auth.rows("importRun"),
      snapshots: (await db.$client.query("SELECT * FROM import.snapshot_record")).rows,
      diffs: (await db.$client.query("SELECT * FROM import.run_diff")).rows,
    });
    const before = await state();
    await expect(write(lost)).rejects.toThrow(HoldLost);
    expect(await state()).toEqual(before);
  });

  it("still reads once the hold is gone", async () => {
    expect(await lost.authoring.rows("word")).toHaveLength(1);
    expect(await lost.authoring.queue()).toHaveLength(1);
    expect(await lost.snapshots.version("jmdict")).toBe("v1");
  });
});
