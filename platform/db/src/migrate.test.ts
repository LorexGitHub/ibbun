import { resolve } from "node:path";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectMigrations, createDb, migrate, workspacePackageDirs, type Db, type Migration } from "./index.ts";
import { startTestPostgres, type TestPostgres } from "./testing.ts";
import { counting, createJobsTable, dsqlError, dyingAt, withDsqlRules } from "./tests/unreliable-pool.ts";

const migration = (id: string, sql: string): Migration => ({ id, schema: id.slice(0, id.indexOf("/")), timestamp: "0", sql });

const EVERYTHING = migration(
  "shop/1.sql",
  `CREATE DOMAIN mood AS text CHECK (VALUE IN ('good', 'bad'));
   CREATE TABLE item (id int PRIMARY KEY, old_name text, junk text, mood mood);
   INSERT INTO item VALUES (1, 'a;b', 'x', 'good');
   CREATE INDEX item_name ON item (old_name);
   UPDATE item SET junk = junk || 'y';
   ALTER TABLE item RENAME COLUMN old_name TO name;
   ALTER TABLE item ADD COLUMN copy text;
   UPDATE item SET copy = junk;
   ALTER TABLE item DROP COLUMN junk;
   ALTER TABLE item ADD CONSTRAINT item_copy CHECK (copy <> '') NOT VALID;
   ALTER TABLE item VALIDATE CONSTRAINT item_copy;
   CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'no; never'; END $$;
   CREATE TRIGGER item_keep BEFORE DELETE ON item FOR EACH ROW EXECUTE FUNCTION refuse();
   CREATE VIEW names AS SELECT name FROM item;
   DROP VIEW names;
   CREATE VIEW copies AS SELECT copy FROM item;`,
);

describe("migrate", () => {
  let server: TestPostgres;
  let db: Db;
  let pool: pg.Pool;
  beforeEach(async () => {
    server = await startTestPostgres();
    db = createDb(server.url, { max: 1 });
    pool = db.$client;
  }, 30_000);
  afterEach(async () => {
    await db.$client.end();
    await server.stop();
  });

  const all = async (sql: string) => (await pool.query(sql)).rows;
  const expireLock = () => pool.query("UPDATE public.ibbun_migration_lock SET expires_at = now() - interval '1 second'").catch(() => undefined);
  const leftovers = () => all("SELECT (SELECT count(*)::int FROM public.ibbun_migration_progress) AS progress, (SELECT count(*)::int FROM public.ibbun_migration_lock) AS locks");
  const reset = () =>
    pool.query("DROP SCHEMA IF EXISTS shop CASCADE; DROP TABLE IF EXISTS public.ibbun_migrations, public.ibbun_migration_progress, public.ibbun_migration_lock");

  const expectComplete = async () => {
    expect(await all("SELECT * FROM shop.item")).toEqual([{ id: 1, name: "a;b", mood: "good", copy: "xy" }]);
    expect(await all("SELECT copy FROM shop.copies")).toEqual([{ copy: "xy" }]);
    expect(await all("SELECT to_regclass('shop.names') AS names, to_regclass('shop.item_name') IS NOT NULL AS indexed")).toEqual([{ names: null, indexed: true }]);
    expect(await all("SELECT convalidated FROM pg_constraint WHERE conname = 'item_copy'")).toEqual([{ convalidated: true }]);
    await expect(pool.query("DELETE FROM shop.item")).rejects.toThrow("no; never");
    expect(await leftovers()).toEqual([{ progress: 0, locks: 0 }]);
  };

  it.each(["before", "after"] as const)(
    "finishes when run again, wherever the connection is lost just %s the database gets a query",
    async (reached) => {
      const watched = counting(pool);
      await migrate(watched.pool, [EVERYTHING]);
      await expectComplete();
      expect(watched.seen.length).toBeGreaterThan(100);
      for (let at = 0; at < watched.seen.length; at++) {
        await reset();
        await migrate(dyingAt(pool, at, reached), [EVERYTHING]).catch((error: Error) => expect(error.message).toContain("connection lost"));
        await expireLock();
        await migrate(pool, [EVERYTHING]);
        await expectComplete();
      }
    },
    300_000,
  );

  it("follows DSQL's rules: one schema change per transaction, none mixed with data, indexes and validation as jobs", async () => {
    await createJobsTable(pool);
    const watched = counting(withDsqlRules(pool));
    expect(await migrate(watched.pool, [EVERYTHING])).toEqual(["shop/1.sql"]);
    await expectComplete();
    expect(watched.seen.filter((s) => s.includes(" ASYNC "))).toHaveLength(2);
    expect((await all("SELECT count(*)::int AS n FROM sys.jobs"))[0]).toEqual({ n: 2 });
  });

  it("the stand-in for DSQL refuses what DSQL refuses", async () => {
    await createJobsTable(pool);
    const client = await withDsqlRules(pool).connect();
    const inOne = async (...statements: string[]) => {
      await client.query("BEGIN");
      try {
        for (const s of statements) await client.query(s);
      } finally {
        await client.query("ROLLBACK");
      }
    };
    await expect(inOne("CREATE TABLE a (id int)", "CREATE TABLE b (id int)")).rejects.toMatchObject({ code: "0A000" });
    await expect(inOne("CREATE TABLE a (id int)", "INSERT INTO a VALUES (1)")).rejects.toMatchObject({ code: "0A000" });
    await expect(inOne("CREATE TABLE a (id int)")).resolves.toBeUndefined();
    await expect(client.query("CREATE INDEX i ON sys.jobs (status)")).rejects.toMatchObject({ code: "0A000" });
    client.release();
  });

  it("builds an index again after its DSQL job failed", async () => {
    await createJobsTable(pool);
    const m = migration("shop/1.sql", "CREATE TABLE item (id int); CREATE INDEX item_id ON item (id);");
    await expect(migrate(withDsqlRules(pool, () => "failed"), [m])).rejects.toThrow(/shop\/1\.sql failed: DSQL job job-1 is failed: as told/);
    await pool.query("DELETE FROM sys.jobs");
    expect(await migrate(withDsqlRules(pool), [m])).toEqual(["shop/1.sql"]);
  });

  it("stops when a DSQL job has no record", async () => {
    await createJobsTable(pool);
    await pool.query("CREATE FUNCTION forget() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$; CREATE TRIGGER forget BEFORE INSERT ON sys.jobs FOR EACH ROW EXECUTE FUNCTION forget()");
    const m = migration("shop/1.sql", "CREATE TABLE item (id int); CREATE INDEX item_id ON item (id);");
    await expect(migrate(withDsqlRules(pool), [m])).rejects.toThrow(/DSQL job job-1 is missing/);
  });

  it("waits for a DSQL job that is still running", async () => {
    await createJobsTable(pool);
    const m = migration("shop/1.sql", "CREATE TABLE item (id int); CREATE INDEX item_id ON item (id);");
    let polls = 0;
    const dsql = withDsqlRules(pool, () => "processing");
    const finishing = {
      connect: async () => {
        const client = await dsql.connect();
        const query = async (text: string, values?: unknown[]) => {
          if (text.includes("FROM sys.jobs") && ++polls === 3) await client.query("UPDATE sys.jobs SET status = 'completed'");
          return client.query(text, values);
        };
        return { query, release: () => client.release() };
      },
    } as unknown as pg.Pool;
    expect(await migrate(finishing, [m])).toEqual(["shop/1.sql"]);
    expect(polls).toBe(3);
  });

  it("names the failing statement's migration, and goes on from there once it is corrected", async () => {
    const start = "CREATE TABLE item (id int); INSERT INTO item VALUES (1);";
    await expect(migrate(pool, [migration("shop/1.sql", `${start} CREATE VIEW v AS SELECT nope FROM item`)])).rejects.toThrow(/shop\/1\.sql failed: .*nope/);
    expect(await all("SELECT * FROM public.ibbun_migrations")).toEqual([]);
    expect(await migrate(pool, [migration("shop/1.sql", `${start} CREATE VIEW v AS SELECT id FROM item`)])).toEqual(["shop/1.sql"]);
    expect(await all("SELECT * FROM shop.v")).toEqual([{ id: 1 }]);
  });

  it("does not take an object it did not create for its own", async () => {
    await pool.query("CREATE SCHEMA shop; CREATE TABLE shop.item (other text); CREATE INDEX item_id ON shop.item (other)");
    for (const sql of ["CREATE TABLE item (id int)", "CREATE INDEX item_id ON item (other)"]) {
      for (let run = 0; run < 2; run++) await expect(migrate(pool, [migration("shop/1.sql", sql)])).rejects.toThrow(/already exists/);
    }
    expect(await all("SELECT to_regclass('shop.item_id') IS NOT NULL AS kept")).toEqual([{ kept: true }]);
  });

  it("refuses to go on when statements that already ran were edited", async () => {
    await expect(migrate(pool, [migration("shop/1.sql", "CREATE TABLE a (id int); CREATE VIEW v AS SELECT nope")])).rejects.toThrow();
    await expect(migrate(pool, [migration("shop/1.sql", "CREATE TABLE b (id int); CREATE VIEW v AS SELECT 1 AS n")])).rejects.toThrow(/edited after 1 of its statements ran/);
  });

  it("refuses an edit to the statement that was running when the connection was lost", async () => {
    const table = (column: string) => [migration("shop/1.sql", `CREATE TABLE a (${column} int)`)];
    const watched = counting(pool);
    await migrate(watched.pool, table("id"));
    await reset();
    const running = watched.seen.findIndex((s) => s.startsWith("CREATE TABLE a"));
    await expect(migrate(dyingAt(pool, running, "after"), table("id"))).rejects.toThrow(/connection lost/);
    await expireLock();
    await expect(migrate(pool, table("other"))).rejects.toThrow(/edited after 0 of its statements ran/);
    expect(await migrate(pool, table("id"))).toEqual(["shop/1.sql"]);
  });

  it.each([
    ["23505", true],
    ["42501", false],
  ])("meets SQLSTATE %s while creating its own tables, and goes on: %s", async (code, goesOn) => {
    const racing = {
      connect: async () => {
        const client = await pool.connect();
        const query = async (text: string, values?: unknown[]) => {
          const result = await client.query(text, values);
          if (text.startsWith("CREATE TABLE IF NOT EXISTS public.ibbun_migrations")) throw dsqlError("told to fail", code);
          return result;
        };
        return { query, release: () => client.release() };
      },
    } as unknown as pg.Pool;
    const run = migrate(racing, [EVERYTHING]);
    await (goesOn ? expect(run).resolves.toEqual(["shop/1.sql"]) : expect(run).rejects.toThrow("told to fail"));
  });

  it("refuses a migration that DSQL cannot run, before it changes anything", async () => {
    const good = migration("shop/1.sql", "CREATE TABLE a (id int)");
    await expect(migrate(pool, [good, migration("shop/2.sql", "CREATE TABLE b (tags text[])")])).rejects.toThrow(/shop\/2\.sql cannot run on DSQL: .*array/);
    expect(await all("SELECT to_regclass('shop.a') AS a, to_regclass('public.ibbun_migrations') AS m")).toEqual([{ a: null, m: null }]);
  });

  it.each([
    ["ibbun_migrations", /shop\/0_old\.sql/],
    ["mojibun_migrations", /mojibun_migrations/],
  ])("leaves a database from before the baseline untouched, known by %s", async (table, reason) => {
    await pool.query(`CREATE TABLE public.${table} (id text PRIMARY KEY); INSERT INTO public.${table} VALUES ('shop/0_old.sql')`);
    const tables = "SELECT table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')";
    const before = await all(tables);
    await expect(migrate(pool, [EVERYTHING])).rejects.toThrow(reason);
    await expect(migrate(pool, [EVERYTHING])).rejects.toThrow(/It was not changed.*new, empty database/);
    expect(await all(tables)).toEqual(before);
  });

  it("ignores applied migrations of packages it was not asked about", async () => {
    await migrate(pool, [migration("other/1.sql", "CREATE TABLE a (id int)")]);
    expect(await migrate(pool, [migration("shop/1.sql", "CREATE TABLE a (id int)")])).toEqual(["shop/1.sql"]);
  });

  describe("the lock", () => {
    const hold = async (until: string) => {
      await migrate(pool, []);
      await pool.query(`INSERT INTO public.ibbun_migration_lock VALUES ('migrate', 'the laptop', now() + interval '${until}')`);
    };

    it.each([
      [0, 1],
      [1, 2],
    ])("waiting %i ms, refuses a second run after %i tries and names the one that holds it", async (lockWaitMs, tries) => {
      await hold("1 minute");
      const watched = counting(pool);
      await expect(migrate(watched.pool, [EVERYTHING], { lockWaitMs })).rejects.toThrow(/another migration is running: the laptop until 20/);
      expect(watched.seen.filter((s) => s.startsWith("INSERT INTO public.ibbun_migration_lock"))).toHaveLength(tries);
      expect(await all("SELECT holder FROM public.ibbun_migration_lock")).toEqual([{ holder: "the laptop" }]);
      expect(await all("SELECT to_regclass('shop.item') AS item")).toEqual([{ item: null }]);
    });

    it("waits for a lock that ends in time", async () => {
      await hold("0.3 seconds");
      expect(await migrate(pool, [EVERYTHING], { lockWaitMs: 10_000 })).toEqual(["shop/1.sql"]);
    });

    it("stops a run whose lock was taken over", async () => {
      const stolen = counting(pool);
      const stealing = {
        connect: async () => {
          const client = await stolen.pool.connect();
          const query = async (text: string, values?: unknown[]) => {
            const result = await client.query(text, values);
            if (text.startsWith("CREATE DOMAIN")) await client.query("UPDATE public.ibbun_migration_lock SET holder = 'the laptop'");
            return result;
          };
          return { query, release: () => client.release() };
        },
      } as unknown as pg.Pool;
      await expect(migrate(stealing, [EVERYTHING])).rejects.toThrow(/lost its lock/);
      expect(await all("SELECT to_regclass('shop.item') AS item")).toEqual([{ item: null }]);
      expect(await all("SELECT holder FROM public.ibbun_migration_lock")).toEqual([{ holder: "the laptop" }]);
    });

    it.runIf(process.env.TEST_DATABASE_URL)("lets two first runs at once apply every migration once", async () => {
      const others = [createDb(server.url, { max: 1 }), createDb(server.url, { max: 1 })];
      const applied = await Promise.all(others.map((other) => migrate(other.$client, [EVERYTHING])));
      expect(applied.flat()).toEqual(["shop/1.sql"]);
      await expectComplete();
      await Promise.all(others.map((other) => other.$client.end()));
    });
  });

  it("repeats a statement that conflicted with another transaction", async () => {
    let conflicts = 2;
    const conflicting = {
      connect: async () => {
        const client = await pool.connect();
        const query = async (text: string, values?: unknown[]) => {
          if (text === "COMMIT" && conflicts-- > 0) throw dsqlError("schema has been updated by another transaction (OC001)", "40001");
          return client.query(text, values);
        };
        return { query, release: () => client.release() };
      },
    } as unknown as pg.Pool;
    await migrate(conflicting, [EVERYTHING]);
    await expectComplete();
  });
});

describe("the migrations in this repository", () => {
  it("all run under DSQL's rules, and a second run applies nothing", async () => {
    const server = await startTestPostgres();
    const db = createDb(server.url, { max: 1 });
    try {
      await createJobsTable(db.$client);
      const migrations = await collectMigrations(await workspacePackageDirs(resolve(import.meta.dirname, "../../..")));
      expect(migrations.length).toBeGreaterThanOrEqual(6);
      const dsql = withDsqlRules(db.$client);
      expect(await migrate(dsql, migrations)).toEqual(migrations.map((m) => m.id));
      expect(await migrate(dsql, migrations)).toEqual([]);
      const { rows } = await db.$client.query("SELECT table_schema || '.' || table_name || '.' || column_name AS c FROM information_schema.columns WHERE data_type = 'ARRAY' AND table_schema NOT IN ('pg_catalog', 'information_schema')");
      expect(rows).toEqual([]);
    } finally {
      await db.$client.end();
      await server.stop();
    }
  }, 60_000);
});
