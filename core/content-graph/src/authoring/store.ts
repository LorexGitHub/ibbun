import { and, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { DbOrTx } from "@ibbun/db";
import { transaction } from "@ibbun/db/transaction";
import { tables, type Graph } from "../graph.ts";
import { recordVersion } from "../schema.ts";

export type TableName = keyof Graph;
export type Row<N extends TableName> = Graph[N][number];
export type Where<N extends TableName> = Partial<Row<N>>;

export type Store = {
  rows<N extends TableName>(name: N, where?: Where<N>): Promise<Row<N>[]>;
  pick<N extends TableName, K extends keyof Row<N>>(name: N, columns: K[], where?: Where<N>): Promise<Pick<Row<N>, K>[]>;
  insert<N extends TableName>(name: N, rows: Row<N>[]): Promise<void>;
  update<N extends TableName>(name: N, where: Where<N>, patch: Partial<Row<N>>): Promise<void>;
  claim<N extends TableName>(name: N, where: Where<N>, patch: Partial<Row<N>>): Promise<boolean>;
  remove<N extends TableName>(name: N, where: Where<N>): Promise<void>;
  removeByIds<N extends TableName>(name: N, ids: string[]): Promise<void>;
  version(recordId: string): Promise<number>;
  versions(recordIds: readonly string[]): Promise<Map<string, number>>;
  bumpVersion(recordId: string, expectedVersion: number): Promise<boolean>;
  forceBumpVersion(recordId: string): Promise<number>;
  atomically<T>(work: (store: Store) => Promise<T>): Promise<T>;
};

const matches = (row: object, where: object) =>
  Object.entries(where).every(([key, value]) => (row as Record<string, unknown>)[key] === value);

const memoryVersions = (graph: Graph): Pick<Store, "version" | "versions" | "bumpVersion" | "forceBumpVersion"> => ({
  version: async (recordId) => graph.recordVersion.find((r) => r.recordId === recordId)?.version ?? 1,
  versions: async (recordIds) => {
    const result = new Map(recordIds.map((id) => [id, 1]));
    for (const row of graph.recordVersion) if (result.has(row.recordId)) result.set(row.recordId, row.version);
    return result;
  },
  bumpVersion: async (recordId, expectedVersion) => {
    const row = graph.recordVersion.find((r) => r.recordId === recordId);
    const current = row?.version ?? 1;
    if (current !== expectedVersion) return false;
    if (row) row.version = current + 1;
    else graph.recordVersion.push({ recordId, version: 2 });
    return true;
  },
  forceBumpVersion: async (recordId) => {
    const row = graph.recordVersion.find((r) => r.recordId === recordId);
    if (row) return ++row.version;
    graph.recordVersion.push({ recordId, version: 2 });
    return 2;
  },
});

export const memoryStore = (graph: Graph): Store => {
  const store: Store = {
    rows: async (name, where = {}) => graph[name].filter((row) => matches(row, where)).map((row) => structuredClone(row)) as never,
    pick: async (name, columns, where = {}) =>
      graph[name].filter((row) => matches(row, where)).map((row) => structuredClone(Object.fromEntries(columns.map((c) => [c, (row as Record<PropertyKey, unknown>)[c]])))) as never,
    insert: async (name, rows) => {
      (graph[name] as object[]).push(...structuredClone(rows));
    },
    update: async (name, where, patch) => {
      for (const row of graph[name]) if (matches(row, where)) Object.assign(row, patch);
    },
    claim: async (name, where, patch) => {
      const hit = graph[name].filter((row) => matches(row, where));
      for (const row of hit) Object.assign(row, patch);
      return hit.length > 0;
    },
    remove: async (name, where) => {
      const rows = graph[name] as object[];
      const kept = rows.filter((row) => !matches(row, where));
      rows.splice(0, rows.length, ...kept);
    },
    removeByIds: async (name, ids) => {
      const rows = graph[name] as unknown as { id: string }[];
      for (let at = rows.length - 1; at >= 0; at--) if (ids.includes(rows[at]!.id)) rows.splice(at, 1);
    },
    ...memoryVersions(graph),
    atomically: async (work) => {
      const before = structuredClone(graph);
      try {
        return await work(store);
      } catch (error) {
        Object.assign(graph, before);
        throw error;
      }
    },
  };
  return store;
};

const condition = (name: TableName, where: object): SQL | undefined => {
  const columns = tables[name] as unknown as Record<string, PgColumn>;
  return and(...Object.entries(where).map(([key, value]) => (value === null ? isNull(columns[key]!) : eq(columns[key]!, value))));
};

const table = (name: TableName) => tables[name] as PgTable;

export const postgresStore = (db: DbOrTx): Store => ({
  rows: async (name, where = {}) => (await db.select().from(table(name)).where(condition(name, where))) as never,
  pick: async (name, columns, where = {}) => {
    const all = tables[name] as unknown as Record<PropertyKey, PgColumn>;
    const selected = Object.fromEntries(columns.map((c) => [c, all[c]!]));
    return (await db.select(selected as Record<string, PgColumn>).from(table(name)).where(condition(name, where))) as never;
  },
  insert: async (name, rows) => {
    if (rows.length) await db.insert(table(name)).values(rows as never);
  },
  update: async (name, where, patch) => {
    await db.update(table(name)).set(patch as never).where(condition(name, where));
  },
  claim: async (name, where, patch) => {
    const { id } = tables[name] as unknown as { id: PgColumn };
    const hit = await db.update(table(name)).set(patch as never).where(condition(name, where)).returning({ id });
    return hit.length > 0;
  },
  remove: async (name, where) => {
    await db.delete(table(name)).where(condition(name, where));
  },
  removeByIds: async (name, ids) => {
    const { id } = tables[name] as unknown as { id: PgColumn };
    if (ids.length) await db.delete(table(name)).where(inArray(id, ids));
  },
  version: async (recordId) => {
    const [row] = await db.select({ version: recordVersion.version }).from(recordVersion).where(eq(recordVersion.recordId, recordId));
    return row?.version ?? 1;
  },
  versions: async (recordIds) => {
    const result = new Map(recordIds.map((id) => [id, 1]));
    if (!recordIds.length) return result;
    const rows = await db
      .select({ recordId: recordVersion.recordId, version: recordVersion.version })
      .from(recordVersion)
      .where(inArray(recordVersion.recordId, [...new Set(recordIds)]));
    for (const row of rows) result.set(row.recordId, row.version);
    return result;
  },
  bumpVersion: async (recordId, expectedVersion) => {
    // why: pre-existing records have no row yet, which represents version 1; insert-on-conflict checks and bumps atomically
    if (expectedVersion === 1) {
      const hit = await db
        .insert(recordVersion)
        .values({ recordId, version: 2 })
        .onConflictDoUpdate({
          target: recordVersion.recordId,
          set: { version: sql`${recordVersion.version} + 1` },
          setWhere: eq(recordVersion.version, 1),
        })
        .returning({ version: recordVersion.version });
      return hit.length > 0;
    }
    const hit = await db
      .update(recordVersion)
      .set({ version: sql`${recordVersion.version} + 1` })
      .where(and(eq(recordVersion.recordId, recordId), eq(recordVersion.version, expectedVersion)))
      .returning({ version: recordVersion.version });
    return hit.length > 0;
  },
  forceBumpVersion: async (recordId) => {
    const [hit] = await db
      .insert(recordVersion)
      .values({ recordId, version: 2 })
      .onConflictDoUpdate({
        target: recordVersion.recordId,
        set: { version: sql`${recordVersion.version} + 1` },
      })
      .returning({ version: recordVersion.version });
    return hit!.version;
  },
  atomically: (work) => transaction(db, (tx) => work(postgresStore(tx))),
});
