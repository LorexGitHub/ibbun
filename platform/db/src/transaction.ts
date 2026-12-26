import type { Db, DbOrTx, Tx } from "./client.ts";
import { retryConflicts } from "./conflict.ts";

const isPool = (db: DbOrTx): db is Db => "$client" in db;

// why: `work` runs again after a conflict, so it must reach the outside world only through `tx`; a nested call cannot retry alone, because the conflict ends the outer transaction
export const transaction = <T>(db: DbOrTx, work: (tx: Tx) => Promise<T>): Promise<T> =>
  isPool(db) ? retryConflicts(() => db.transaction(work)) : db.transaction(work);
