import { and, eq, inArray, sql } from "drizzle-orm";
import type { Dataset, Records } from "@ibbun/content-graph/authoring";
import { transaction, type DbOrTx, type Tx } from "@ibbun/db";
import { runDiff, snapshot, snapshotRecord } from "../db/schema.ts";
import type { Diff } from "./diff.ts";

export type Counted = { added: number; changed: number; gone: number };

export type Changes<D extends Dataset> = { upserts: Records[D][]; deletes: string[] };

export interface Snapshots {
  version(dataset: Dataset): Promise<string | null>;
  latest<D extends Dataset>(dataset: D): Promise<{ upstreamVersion: string; records: Records[D][] } | null>;
  apply<D extends Dataset>(dataset: D, upstreamVersion: string, changes: Changes<D>): Promise<void>;
  saveDiff(importRunId: string, diff: Diff): Promise<void>;
  diffs(importRunIds: string[]): Promise<Map<string, Counted>>;
}

export const counted = (diff: Diff): Counted => ({ added: diff.added.length, changed: diff.changed.length, gone: diff.gone.length });

const STEP_ROWS = 1000;
const STEP_BYTES = 4 * 1024 * 1024;

export const steps = <T>(items: T[]): T[][] => {
  const all: T[][] = [];
  let bytes = Number.POSITIVE_INFINITY;
  for (const item of items) {
    const size = Buffer.byteLength(JSON.stringify(item));
    const last = all.at(-1);
    if (!last || last.length === STEP_ROWS || bytes + size > STEP_BYTES) {
      all.push([item]);
      bytes = size;
    } else {
      last.push(item);
      bytes += size;
    }
  }
  return all;
};

type Transact = <T>(work: (tx: Tx) => Promise<T>) => Promise<T>;

export const postgresSnapshots = (db: DbOrTx, transact: Transact = (work) => transaction(db, work)): Snapshots => ({
  async version(dataset) {
    const [head] = await db.select().from(snapshot).where(eq(snapshot.dataset, dataset));
    return head ? head.upstreamVersion : null;
  },

  async latest(dataset) {
    const [head] = await db.select().from(snapshot).where(eq(snapshot.dataset, dataset));
    const rows = await db.select().from(snapshotRecord).where(eq(snapshotRecord.dataset, dataset));
    if (!head && !rows.length) return null;
    return { upstreamVersion: head ? head.upstreamVersion : "", records: rows.map((r) => r.record) as never };
  },

  apply: async (dataset, upstreamVersion, changes) => {
    for (const keys of steps(changes.deletes)) {
      await transact((tx) => tx.delete(snapshotRecord).where(and(eq(snapshotRecord.dataset, dataset), inArray(snapshotRecord.key, keys))));
    }
    for (const records of steps(changes.upserts)) {
      const rows = records.map((record) => ({ dataset, key: record.key, record }));
      await transact((tx) => tx.insert(snapshotRecord).values(rows).onConflictDoUpdate({ target: [snapshotRecord.dataset, snapshotRecord.key], set: { record: sql`excluded.record` } }));
    }
    await transact((tx) => tx.insert(snapshot).values({ dataset, upstreamVersion }).onConflictDoUpdate({ target: snapshot.dataset, set: { upstreamVersion } }));
  },

  saveDiff: async (importRunId, diff) => {
    const counts = counted(diff);
    await db.insert(runDiff).values({ importRunId, ...counts }).onConflictDoUpdate({ target: runDiff.importRunId, set: counts });
  },

  diffs: async (importRunIds) => {
    if (!importRunIds.length) return new Map();
    const rows = await db.select().from(runDiff).where(inArray(runDiff.importRunId, importRunIds));
    return new Map(rows.map(({ importRunId, ...c }) => [importRunId, c]));
  },
});

export const memorySnapshots = (): Snapshots => {
  const heads = new Map<string, { upstreamVersion: string; records: Map<string, { key: string }> }>();
  const diffs = new Map<string, Counted>();
  return {
    version: async (dataset) => {
      const head = heads.get(dataset);
      return head ? head.upstreamVersion : null;
    },
    latest: async (dataset) => {
      const head = heads.get(dataset);
      return head ? ({ upstreamVersion: head.upstreamVersion, records: structuredClone([...head.records.values()]) } as never) : null;
    },
    apply: async (dataset, upstreamVersion, { upserts, deletes }) => {
      const head = heads.get(dataset);
      const records = head ? head.records : new Map();
      for (const key of deletes) records.delete(key);
      for (const record of upserts) records.set(record.key, structuredClone(record));
      heads.set(dataset, { upstreamVersion, records });
    },
    saveDiff: async (importRunId, diff) => void diffs.set(importRunId, counted(diff)),
    diffs: async (ids) => new Map(ids.flatMap((id) => (diffs.has(id) ? [[id, diffs.get(id)!] as const] : []))),
  };
};
