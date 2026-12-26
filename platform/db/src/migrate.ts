import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { createAppRole, createSchema } from "./app-role.ts";
import type { Migration } from "./collect.ts";
import { retryConflicts } from "./conflict.ts";
import { LOCK_TABLE, lockMigrations, type MigrationLock } from "./migration-lock.ts";
import { alreadyApplied, forDialect, indexName, refusal, splitStatements, type Dialect, type Statement } from "./statements.ts";

const SCHEMA = /^[a-z][a-z0-9_]*$/;
const JOB_POLL_MS = 200;
const LOCK_WAIT_MS = 30_000;
const CREATED_BY_ANOTHER = ["23505", "42P06", "42P07", "42710"];

type Parsed = Migration & { statements: Statement[] };
type Progress = { done: number; done_digest: string; running_digest: string | null };
type Session = { client: pg.PoolClient; lock: MigrationLock; dialect: Dialect; appRoleArn?: string };

const digest = (statements: Statement[]) => createHash("sha256").update(JSON.stringify(statements.map((s) => s.text))).digest("hex");

const codeOf = (error: unknown) => (error instanceof pg.DatabaseError && error.code) || "";

const parse = (m: Migration): Parsed => {
  if (!SCHEMA.test(m.schema)) throw new Error(`migration ${m.id}: "${m.schema}" is not a valid schema name`);
  const statements = splitStatements(m.sql);
  for (const s of statements) {
    const reason = refusal(s);
    if (reason) throw new Error(`migration ${m.id} cannot run on DSQL: ${reason}\n${s.text}`);
  }
  return { ...m, statements };
};

const inTransaction = (client: pg.PoolClient, work: () => Promise<unknown>) =>
  retryConflicts(async () => {
    await client.query("BEGIN");
    try {
      await work();
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  });

const packageOf = (id: string) => id.split("/")[0]!;

const appliedIds = async (client: pg.PoolClient) =>
  new Set((await client.query<{ id: string }>("SELECT id FROM public.ibbun_migrations")).rows.map((r) => r.id));

const refuseReplacedHistory = async (client: pg.PoolClient, migrations: Migration[]) => {
  const { rows } = await client.query("SELECT to_regclass('public.ibbun_migrations') AS current, to_regclass('public.mojibun_migrations') AS renamed");
  const applied = rows[0].current ? await appliedIds(client) : new Set<string>();
  const known = new Set(migrations.map((m) => m.id));
  const pending = new Set(migrations.filter((m) => !applied.has(m.id)).map((m) => packageOf(m.id)));
  const replaced = rows[0].renamed ? "public.mojibun_migrations" : [...applied].find((id) => !known.has(id) && pending.has(packageOf(id)));
  if (replaced)
    throw new Error(
      `this database was built by migrations that a new baseline replaced (${replaced}). It was not changed. Point DATABASE_URL at a new, empty database, migrate it and import the content again`,
    );
};

const savepoint = (statements: Statement[], done: number): Progress => {
  const next = statements[done];
  return { done, done_digest: digest(statements.slice(0, done)), running_digest: next && !next.changesData ? digest([next]) : null };
};

const save = ({ client }: Session, id: string, p: Progress) =>
  client.query(
    `INSERT INTO public.ibbun_migration_progress (id, done, done_digest, running_digest) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET done = excluded.done, done_digest = excluded.done_digest, running_digest = excluded.running_digest`,
    [id, p.done, p.done_digest, p.running_digest],
  );

const savepointNone: Progress = { done: 0, done_digest: digest([]), running_digest: null };

const load = async ({ client }: Session, { id, statements }: Parsed): Promise<Progress> => {
  const [saved = savepointNone] = (
    await client.query<Progress>("SELECT done, done_digest, running_digest FROM public.ibbun_migration_progress WHERE id = $1", [id])
  ).rows;
  const now = savepoint(statements, saved.done);
  const changed = now.done_digest !== saved.done_digest || (saved.running_digest !== null && now.running_digest !== saved.running_digest);
  if (changed) throw new Error(`migration ${id} was edited after ${saved.done} of its statements ran; restore those statements`);
  return saved;
};

const finishJob = async ({ client, lock }: Session, job: string): Promise<void> => {
  for (;;) {
    const { rows } = await client.query<{ status: string; details: string }>("SELECT status, details FROM sys.jobs WHERE job_id = $1", [job]);
    const [state = { status: "missing", details: "no row in sys.jobs" }] = rows;
    if (state.status === "completed") return;
    if (!["submitted", "processing"].includes(state.status)) throw new Error(`DSQL job ${job} is ${state.status}: ${state.details}`);
    await retryConflicts(lock.renew);
    await sleep(JOB_POLL_MS);
  }
};

const runIn = async ({ client }: Session, schema: string, statement: string) => {
  let rows: { job_id?: string }[] = [];
  await inTransaction(client, async () => {
    await client.query(`SET LOCAL search_path TO "${schema}", public`);
    rows = (await client.query(statement)).rows;
  });
  return rows[0]?.job_id;
};

const changeSchema = async (session: Session, schema: string, statement: Statement, inDoubt: boolean) => {
  const text = forDialect(statement, session.dialect);
  if (text === null) return;
  const index = inDoubt && indexName(statement);
  if (index) await runIn(session, schema, `DROP INDEX IF EXISTS ${index}`);
  try {
    const job = await runIn(session, schema, text);
    if (job) await finishJob(session, job);
  } catch (error) {
    if (inDoubt && alreadyApplied(statement, codeOf(error))) return;
    throw error;
  }
};

const step = async (session: Session, { id, schema, statements }: Parsed, done: number, inDoubt: boolean) => {
  const { client, lock } = session;
  const statement = statements[done]!;
  const next = savepoint(statements, done + 1);
  if (statement.changesData)
    return inTransaction(client, async () => {
      await lock.renew();
      await client.query(`SET LOCAL search_path TO "${schema}", public`);
      await client.query(statement.text);
      await save(session, id, next);
    });
  try {
    await changeSchema(session, schema, statement, inDoubt);
  } catch (error) {
    // why: a statement the database refused did not run; after a lost connection or a failed job that is in doubt, and the next run settles it
    if (codeOf(error)) await save(session, id, { ...savepoint(statements, done), running_digest: null }).catch(() => undefined);
    throw error;
  }
  await inTransaction(client, async () => {
    await lock.renew();
    await save(session, id, next);
  });
};

const apply = async (session: Session, migration: Parsed) => {
  const { client, lock } = session;
  const { id, statements } = migration;
  const { done: start, running_digest: unsettled } = await load(session, migration);
  await inTransaction(client, async () => {
    await lock.renew();
    await save(session, id, savepoint(statements, start));
  });
  for (let done = start; done < statements.length; done++) await step(session, migration, done, done === start && unsettled !== null);
  await inTransaction(client, async () => {
    await lock.renew();
    await client.query("INSERT INTO public.ibbun_migrations (id) VALUES ($1)", [id]);
    await client.query("DELETE FROM public.ibbun_migration_progress WHERE id = $1", [id]);
  });
};

const applyPending = async (session: Session, migrations: Parsed[], create: (statement: string) => Promise<void>) => {
  const run = (statement: string) => retryConflicts(() => session.client.query(statement));
  await createAppRole(run, create, session.dialect, session.appRoleArn);
  const done = await appliedIds(session.client);
  const pending = migrations.filter((m) => !done.has(m.id));
  for (const schema of new Set(pending.map((m) => m.schema))) await createSchema(run, create, schema);
  for (const m of pending) {
    await apply(session, m).catch((error: Error) => {
      throw new Error(`migration ${m.id} failed: ${error.message}`, { cause: error });
    });
  }
  return pending.map((m) => m.id);
};

type MigrateOptions = { lockWaitMs?: number; appRoleArn?: string };

export const migrate = async (pool: pg.Pool, migrations: Migration[], { lockWaitMs = LOCK_WAIT_MS, appRoleArn }: MigrateOptions = {}): Promise<string[]> => {
  const parsed = migrations.map(parse);
  const client = await pool.connect();
  // why: two first runs can create the same object at once, and Postgres then fails one of them even with IF NOT EXISTS
  const create = async (statement: string) => {
    await retryConflicts(() => client.query(statement)).catch((error: unknown) => {
      if (!CREATED_BY_ANOTHER.includes(codeOf(error))) throw error;
    });
  };
  try {
    await refuseReplacedHistory(client, parsed);
    await create("CREATE TABLE IF NOT EXISTS public.ibbun_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    await create(
      "CREATE TABLE IF NOT EXISTS public.ibbun_migration_progress (id text PRIMARY KEY, done integer NOT NULL, done_digest text NOT NULL, running_digest text)",
    );
    await create(LOCK_TABLE);
    const lock = await lockMigrations(client, lockWaitMs);
    try {
      const onDsql = (await client.query("SELECT to_regclass('sys.jobs') AS jobs")).rows[0].jobs !== null;
      return await applyPending({ client, lock, dialect: onDsql ? "dsql" : "postgres", appRoleArn }, parsed, create);
    } finally {
      await lock.release().catch(() => undefined);
    }
  } finally {
    client.release();
  }
};
