import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthoring, type SentenceRecord, type WordRecord } from "@ibbun/content-graph/authoring";
import { createLevels } from "@ibbun/content-graph/levels";
import { migrateContentGraph } from "@ibbun/content-graph/testing";
import { collectMigrations, createDb, migrate, transaction, type Db, type Tx } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { memoryRawFiles } from "./raw-files.ts";
import { runImport, type ImportDeps } from "./run.ts";
import { postgresSnapshots } from "./snapshots.ts";
import type { Source } from "./source.ts";

const word = (key: string, text: string, reading: string, ...glosses: string[]): WordRecord => ({
  key,
  forms: [text],
  readings: [{ text: reading, pitchAccent: null }],
  senses: glosses.map((gloss) => ({ partsOfSpeech: ["v1"], glosses: [gloss] })),
  priorityTags: [],
  usuallyKana: false,
});

const sentence = (key: string, text: string): SentenceRecord => ({
  key,
  text,
  translationEn: `translation ${key}`,
  tokens: [],
  links: [{ entry: "1", form: "食べる", reading: null, sense: 2, start: 0, end: 1 }],
  author: "ann",
  licence: "cc-by-2.0-fr",
});

const source = <D extends "jmdict" | "tatoeba">(dataset: D, version: string, records: unknown[]): Source<D> => ({
  dataset,
  latest: async () => version,
  download: async () => [{ name: "r.json", bytes: new TextEncoder().encode(JSON.stringify(records)) }],
  parse: () => records as never,
});

const FIRST = [
  word("1", "食べる", "たべる", "to eat", "to live on"),
  word("2", "飲む", "のむ", "to drink"),
  word("3", "見る", "みる", "to see"),
  word("4", "寝る", "ねる", "to sleep"),
];
const SENTENCES = [sentence("10", "食べる一"), sentence("11", "食べる二"), sentence("12", "食べる三")];
const SECOND = [
  word("1", "食べる", "たべる", "to eat"),
  word("2", "飲む", "のむ", "to drink", "to swallow"),
  word("5", "見る", "みる", "to see"),
  word("6", "書く", "かく", "to write"),
];

const OPTIONS = { release: true, stepRows: 1 };

const imports = async (deps: ImportDeps) => {
  await runImport(deps, source("jmdict", "v1", FIRST), OPTIONS);
  await runImport(deps, source("tatoeba", "v1", SENTENCES), OPTIONS);
  await runImport(deps, source("jmdict", "v2", SECOND), OPTIONS);
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIMES = new Set(["at", "appliedAt", "applied_at"]);

const TABLES = [
  "import_run", "provenance", "word", "word_form", "word_reading", "word_sense", "sentence", "sentence_uses_word",
  "word_superseded_by", "source_key", "record_version", "queue_entry", "level_candidate", "computed_level", "level_process",
].map((t) => `content_graph.${t}`).concat("content_graph.import_progress", "import.snapshot", "import.snapshot_record", "import.run_diff");

const described = async (db: Db) => {
  const rows: { table: string; row: Record<string, unknown> }[] = [];
  for (const table of TABLES) for (const { row } of (await db.$client.query(`SELECT to_jsonb(t) AS row FROM ${table} t`)).rows) rows.push({ table, row });
  const byId = new Map(rows.flatMap((r) => (typeof r.row.id === "string" ? [[r.row.id, r] as const] : [])));
  const describeValue = (value: unknown, seen: Set<string>): unknown => {
    if (typeof value === "string" && UUID.test(value)) {
      const found = byId.get(value);
      if (!found) return "missing";
      return seen.has(value) ? "self" : describeRow(found, new Set(seen).add(value));
    }
    if (Array.isArray(value)) return value.map((v) => describeValue(v, seen));
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).filter(([k]) => !TIMES.has(k)).map(([k, v]) => [k, describeValue(v, seen)]));
  };
  const describeRow = ({ table, row }: (typeof rows)[number], seen: Set<string>): string => {
    const { id: _id, ...rest } = row;
    return JSON.stringify([table, describeValue(rest, seen)]);
  };
  return rows.map((r) => describeRow(r, new Set(typeof r.row.id === "string" ? [r.row.id] : []))).sort();
};

class Killed extends Error {}

describe.runIf(process.env.TEST_DATABASE_URL)("an import killed part way and run again, on a real Postgres", () => {
  let pg: TestPostgres;
  const open: Db[] = [];

  const fresh = async () => {
    const own = await startTestPostgres();
    const db = createDb(own.url, { max: 4 });
    await migrateContentGraph(db);
    await migrate(db.$client, await collectMigrations([resolve(import.meta.dirname, "..")]));
    open.push(db);
    return { db, stop: async () => { await db.$client.end(); await own.stop(); } };
  };

  const depsOn = (db: Db, killAt: number) => {
    let steps = 0;
    const transact = <T>(work: (tx: Tx) => Promise<T>) =>
      transaction(db, async (tx) => {
        const result = await work(tx);
        if (++steps === killAt) throw new Killed();
        return result;
      });
    const deps: ImportDeps = { authoring: createAuthoring(db, undefined, transact), snapshots: postgresSnapshots(db, transact), raw: memoryRawFiles() };
    return { deps, steps: () => steps, levels: createLevels(db, undefined, transact) };
  };

  let expected: string[];
  let total: number;

  beforeAll(async () => {
    pg = await startTestPostgres();
    const whole = await fresh();
    const run = depsOn(whole.db, 0);
    await imports(run.deps);
    await run.levels.rebuild();
    total = run.steps();
    expected = await described(whole.db);
    await whole.stop();
  }, 120_000);

  afterAll(async () => {
    await pg.stop();
  });

  it("takes many transactions, so there are many places to die", () => {
    expect(total).toBeGreaterThan(20);
  });

  it("ends up as an uninterrupted import does, wherever it was killed", async () => {
    for (let killAt = 1; killAt <= total; killAt++) {
      const own = await fresh();
      const dying = depsOn(own.db, killAt);
      await expect(imports(dying.deps).then(() => dying.levels.rebuild())).rejects.toThrow(Killed);
      const again = depsOn(own.db, 0);
      await imports(again.deps);
      await again.levels.rebuild();
      expect(await described(own.db), `killed at transaction ${killAt} of ${total}`).toEqual(expected);
      await own.stop();
    }
  }, 600_000);
});

describe.runIf(process.env.TEST_DATABASE_URL)("an interrupted import, on a real Postgres", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 4 });
    await migrateContentGraph(db);
    await migrate(db.$client, await collectMigrations([resolve(import.meta.dirname, "..")]));
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });

  const dying = (commits: number) => {
    let left = commits;
    const transact = <T>(work: (tx: Tx) => Promise<T>) =>
      transaction(db, async (tx) => {
        if (left-- === 0) throw new Killed();
        return work(tx);
      });
    return createAuthoring(db, undefined, transact);
  };
  const run = { upstreamVersion: "v1", checksum: "c" };

  it("has no applied version, and holds back the datasets built on it", async () => {
    const authoring = createAuthoring(db);
    await expect(dying(2).applySnapshot("jmdict", run, FIRST, OPTIONS)).rejects.toThrow(Killed);
    expect(await authoring.rows("importRun", { status: "applied" })).toEqual([]);
    expect(await authoring.rows("word")).toHaveLength(1);
    await expect(authoring.applySnapshot("tatoeba", run, SENTENCES, OPTIONS)).rejects.toThrow("Run the jmdict import again first");
  });

  it("is given up for a newer version, which keeps what it wrote and still finishes", async () => {
    const authoring = createAuthoring(db);
    const report = await authoring.applySnapshot("jmdict", { upstreamVersion: "v2", checksum: "d" }, SECOND, OPTIONS);
    expect(report).toMatchObject({ status: "applied", counts: { added: 3, retired: 0 } });
    expect((await authoring.rows("importRun")).map((r) => [r.upstreamVersion, r.status]).sort()).toEqual([["v1", "superseded"], ["v2", "applied"]]);
    expect(await authoring.rows("importProgress")).toEqual([]);
  });

  it("is finished by a plain rerun after a release, though the breaker once held that version", async () => {
    const authoring = createAuthoring(db);
    const deps: ImportDeps = { authoring, snapshots: postgresSnapshots(db), raw: memoryRawFiles() };
    const third = source<"jmdict">("jmdict", "v3", [word("9", "泳ぐ", "およぐ", "to swim")]);
    expect((await runImport(deps, third)).report.status).toBe("breaker tripped");
    await expect(runImport({ ...deps, authoring: dying(1) }, third, OPTIONS)).rejects.toThrow(Killed);
    expect((await runImport(deps, third)).report.status).toBe("applied");
  });

  it("keeps a large snapshot's old version until its last step", async () => {
    const records = Array.from({ length: 2500 }, (_, i) => ({ key: String(i), level: "N5" as const }));
    let commits = 0;
    const snapshots = postgresSnapshots(db, (work) =>
      transaction(db, async (tx) => {
        if (++commits === 3) throw new Killed();
        return work(tx);
      }),
    );
    await expect(snapshots.apply("yomitan", "v1", { upserts: records, deletes: [] })).rejects.toThrow(Killed);
    expect(await snapshots.version("yomitan")).toBeNull();
    expect((await snapshots.latest("yomitan"))?.records).toHaveLength(2000);
    await postgresSnapshots(db).apply("yomitan", "v1", { upserts: records, deletes: [] });
    expect(await snapshots.version("yomitan")).toBe("v1");
    expect((await snapshots.latest("yomitan"))?.records).toHaveLength(2500);
  });
});
