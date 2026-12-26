import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import type pg from "pg";
import { retryConflicts } from "./conflict.ts";

const LEASE = "10 minutes";
const POLL_MS = 100;

export const LOCK_TABLE =
  "CREATE TABLE IF NOT EXISTS public.ibbun_migration_lock (name text PRIMARY KEY, holder text NOT NULL, expires_at timestamptz NOT NULL)";

export type MigrationLock = { renew: () => Promise<void>; release: () => Promise<void> };

const take = async (client: pg.PoolClient, holder: string) =>
  (
    await client.query(
      `INSERT INTO public.ibbun_migration_lock AS held (name, holder, expires_at) VALUES ('migrate', $1, now() + interval '${LEASE}')
       ON CONFLICT (name) DO UPDATE SET holder = excluded.holder, expires_at = excluded.expires_at WHERE held.expires_at < now()`,
      [holder],
    )
  ).rowCount === 1;

const refuse = async (client: pg.PoolClient): Promise<never> => {
  const { rows } = await client.query<{ holder: string; expires_at: Date }>("SELECT holder, expires_at FROM public.ibbun_migration_lock");
  const held = rows.map((r) => `${r.holder} until ${r.expires_at.toISOString()}`).join();
  throw new Error(`another migration is running: ${held}. If it crashed, its lock ends then`);
};

export const lockMigrations = async (client: pg.PoolClient, waitMs: number): Promise<MigrationLock> => {
  const holder = `${hostname()} pid ${process.pid} ${randomUUID()}`;
  for (let left = waitMs; !(await retryConflicts(() => take(client, holder))); left -= POLL_MS) {
    if (left <= 0) await refuse(client);
    await sleep(POLL_MS);
  }
  return {
    renew: async () => {
      const { rowCount } = await client.query(
        `UPDATE public.ibbun_migration_lock SET expires_at = now() + interval '${LEASE}' WHERE holder = $1`,
        [holder],
      );
      if (!rowCount) throw new Error("this migration lost its lock to another one and stopped");
    },
    release: async () => {
      await retryConflicts(() => client.query("DELETE FROM public.ibbun_migration_lock WHERE holder = $1", [holder]));
    },
  };
};
