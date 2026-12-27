import type { Store } from "../store.ts";

// why: Aurora DSQL refuses a transaction over 3,000 changed rows or 10 MiB, so a step closes well below both
export const STEP_ROWS = 1000;
const STEP_BYTES = 4 * 1024 * 1024;

export const metered = (tx: Store, stepRows: number) => {
  let rows = 0;
  let bytes = 0;
  const count = (changed: number, payload: unknown) => {
    rows += changed;
    bytes += Buffer.byteLength(JSON.stringify(payload));
  };
  const store: Store = {
    ...tx,
    insert: async (name, added) => {
      count(added.length, added);
      await tx.insert(name, added);
    },
    update: async (name, where, patch) => {
      count(1, patch);
      await tx.update(name, where, patch);
    },
    remove: async (name, where) => {
      count((await tx.rows(name, where)).length, where);
      await tx.remove(name, where);
    },
    forceBumpVersion: async (recordId) => {
      count(1, recordId);
      return tx.forceBumpVersion(recordId);
    },
  };
  return { store, full: () => rows >= stepRows || bytes >= STEP_BYTES };
};
