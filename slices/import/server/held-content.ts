import { hostname } from "node:os";
import { createAuthoring, type Authoring } from "@ibbun/content-graph/authoring";
import { createLevels, type Levels } from "@ibbun/content-graph/levels";
import type { Db } from "@ibbun/db";
import { withHold, type Held } from "./hold.ts";
import { postgresSnapshots, type Snapshots } from "./snapshots.ts";

export type ImportContent = {
  authoring: Authoring;
  transact: <T>(work: (authoring: Authoring) => Promise<T>) => Promise<T>;
  snapshots: Snapshots;
  levels: Levels;
};

const READS: ReadonlySet<string> = new Set<keyof Authoring>([
  "rows",
  "pick",
  "version",
  "versions",
  "decisions",
  "approvalState",
  "kanjiFacts",
  "isSuspended",
  "checkMatcherRule",
  "generationRunsSince",
  "queue",
]);

type Method = (...args: unknown[]) => Promise<unknown>;
const methods = (authoring: Authoring) => authoring as unknown as Record<string, Method>;

const heldAuthoring = (db: Db, { transact }: Held): Authoring => {
  const held = Object.entries(methods(createAuthoring(db))).map(([name, call]): [string, Method] => [
    name,
    READS.has(name) ? call : (...args) => transact((tx) => methods(createAuthoring(tx))[name]!(...args)),
  ]);
  // why: an import runs in many transactions, each of which takes the hold itself
  const { applySnapshot } = createAuthoring(db, undefined, transact);
  return { ...(Object.fromEntries(held) as unknown as Authoring), applySnapshot };
};

const heldSnapshots = (db: Db, { transact }: Held): Snapshots => ({
  ...postgresSnapshots(db, transact),
  saveDiff: (...args) => transact((tx) => postgresSnapshots(tx).saveDiff(...args)),
});

export const holdImport = <T>(db: Db, task: string, work: (content: ImportContent) => Promise<T>): Promise<T> =>
  withHold(db, { machine: hostname(), task }, (held) =>
    work({
      authoring: heldAuthoring(db, held),
      transact: (inner) => held.transact((tx) => inner(createAuthoring(tx))),
      snapshots: heldSnapshots(db, held),
      levels: createLevels(db, undefined, held.transact),
    }),
  );
