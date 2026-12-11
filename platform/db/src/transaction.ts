import type { Db, Tx } from "./client.ts";

export const transaction = <T>(db: Db, work: (tx: Tx) => Promise<T>): Promise<T> =>
  db.transaction(work);
