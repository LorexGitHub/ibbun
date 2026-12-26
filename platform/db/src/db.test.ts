import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CONNECT_TIMEOUT_MS, type TokenSigner } from "./client.ts";
import { parseCliArgs, parseDbEnv, parseMigrateEnv } from "./env.ts";
import { collectMigrations, createDb, migrate, parseMigrationFile, transaction, workspacePackageDirs, type Db } from "./index.ts";
import { startTestPostgres, type TestPostgres } from "./testing.ts";

const testServer = process.env.TEST_DATABASE_URL;

const writePackage = async (root: string, group: string, name: string, files: Record<string, string>) => {
  const dir = join(root, group, name);
  await mkdir(join(dir, "db", "migrations"), { recursive: true });
  for (const [file, sql] of Object.entries(files)) await writeFile(join(dir, "db", "migrations", file), sql);
  return dir;
};

describe("collectMigrations", () => {
  it("orders migrations from every package by timestamp, whatever the package", async () => {
    const root = await mkdtemp(join(tmpdir(), "mig-"));
    const a = await writePackage(root, "core", "progress", {
      "20260102000000_second.sql": "select 2",
      "20260104000000_fourth.sql": "select 4",
    });
    const b = await writePackage(root, "slices", "cram", {
      "20260101000000_first.sql": "select 1",
      "20260103000000_third.sql": "select 3",
    });
    const ordered = await collectMigrations([a, b]);
    expect(ordered.map((m) => m.id)).toEqual([
      "cram/20260101000000_first.sql",
      "progress/20260102000000_second.sql",
      "cram/20260103000000_third.sql",
      "progress/20260104000000_fourth.sql",
    ]);
  });

  it("ignores a package with no migrations", async () => {
    const root = await mkdtemp(join(tmpdir(), "mig-"));
    await mkdir(join(root, "slices", "empty"), { recursive: true });
    expect(await collectMigrations([join(root, "slices", "empty")])).toEqual([]);
  });

  it("maps a package directory to a Postgres schema name, and reads the timestamp off the file name", () => {
    expect(parseMigrationFile("/x/core/content-graph", "20260101000000_init.sql", "select 1")).toEqual({
      id: "content-graph/20260101000000_init.sql",
      schema: "content_graph",
      timestamp: "20260101000000",
      sql: "select 1",
    });
  });

  it("rejects a package directory that is not a safe schema name", () => {
    expect(() => parseMigrationFile('/x/core/bad"name', "20260101000000_init.sql", "")).toThrow(/schema name/);
  });

  it("lists the package directories under apps, core, platform and slices, and nothing else", async () => {
    const root = await mkdtemp(join(tmpdir(), "ws-"));
    for (const dir of ["apps/api", "core/progress", "platform/db", "slices/cram", "scripts/gates", "docs/adr"]) await mkdir(join(root, dir), { recursive: true });
    await writeFile(join(root, "slices", "README.md"), "not a package");
    expect((await workspacePackageDirs(root)).map((d) => d.slice(root.length + 1).replaceAll("\\", "/")).sort()).toEqual(["apps/api", "core/progress", "platform/db", "slices/cram"]);
  });

  it("lists no package directories where there are none", async () => {
    expect(await workspacePackageDirs(await mkdtemp(join(tmpdir(), "ws-")))).toEqual([]);
  });

  it("rejects a migration without a timestamp prefix", () => {
    expect(() => parseMigrationFile("/x/core/progress", "init.sql", "")).toThrow(/YYYYMMDDHHmmss/);
  });
});

const isolated = async (first: TestPostgres, second: TestPostgres) => {
  const a = createDb(first.url, { max: 1 });
  const b = createDb(second.url, { max: 1 });
  try {
    await a.$client.query("CREATE TABLE only_in_first (n int)");
    const { rows } = await b.$client.query("SELECT to_regclass('only_in_first') AS t");
    return rows[0].t === null;
  } finally {
    await a.$client.end();
    await b.$client.end();
  }
};

const reachable = async (url: string) => {
  const db = createDb(url, { max: 1 });
  try {
    await db.$client.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await db.$client.end();
  }
};

describe("startTestPostgres", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("without TEST_DATABASE_URL, starts an in-process Postgres per caller, gone after stop", async () => {
    vi.stubEnv("TEST_DATABASE_URL", "");
    const first = await startTestPostgres();
    const second = await startTestPostgres();
    expect(await isolated(first, second)).toBe(true);
    await first.stop();
    await second.stop();
    expect(await reachable(first.url)).toBe(false);
  });

  it.runIf(process.env.TEST_DATABASE_URL)(
    "with TEST_DATABASE_URL, creates a fresh database per caller on that server, dropped after stop",
    async () => {
      const first = await startTestPostgres();
      const second = await startTestPostgres();
      expect(new URL(first.url).host).toBe(new URL(String(testServer)).host);
      expect(await isolated(first, second)).toBe(true);
      await first.stop();
      await second.stop();
      expect(await reachable(first.url)).toBe(false);
      expect(await reachable(String(testServer))).toBe(true);
    },
  );
});

describe("migrate and transaction, against Postgres", () => {
  let pg: Awaited<ReturnType<typeof startTestPostgres>>;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });

  const migration = (id: string, schema: string, sql: string) => ({ id, schema, timestamp: "0", sql });

  it("creates one schema per package and puts the package's tables in it", async () => {
    const applied = await migrate(db.$client, [
      migration("progress/1.sql", "progress", "CREATE TABLE reviews (id int)"),
      migration("cram/1.sql", "cram", "CREATE TABLE reviews (id int)"),
    ]);
    expect(applied).toEqual(["progress/1.sql", "cram/1.sql"]);
    const { rows } = await db.$client.query(
      "SELECT table_schema FROM information_schema.tables WHERE table_name = 'reviews' ORDER BY 1",
    );
    expect(rows.map((r) => r.table_schema)).toEqual(["cram", "progress"]);
  });

  it("applies nothing the second time", async () => {
    const m = migration("learner/1.sql", "learner", "CREATE TABLE accounts (id int)");
    expect(await migrate(db.$client, [m])).toEqual(["learner/1.sql"]);
    expect(await migrate(db.$client, [m])).toEqual([]);
  });

  it("commits a transaction that resolves and rolls back one that throws", async () => {
    await db.$client.query("CREATE TABLE tx_probe (n int)");
    await transaction(db, (tx) => tx.execute(sql`INSERT INTO tx_probe VALUES (1)`));
    await expect(
      transaction(db, async (tx) => {
        await tx.execute(sql`INSERT INTO tx_probe VALUES (2)`);
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");
    const { rows } = await db.$client.query("SELECT n FROM tx_probe");
    expect(rows).toEqual([{ n: 1 }]);
  });
});

describe("createDb", () => {
  afterEach(() => vi.unstubAllEnvs());

  const poolOptions = (db: Db) => db.$client.options as typeof db.$client.options & { password?: unknown };

  const dsqlUrl = "postgres://ibbun_app@abc.dsql.eu-north-1.on.aws:5432/postgres";

  it("with an IAM region, signs a fresh token for every new connection and verifies TLS against the public CAs", async () => {
    const targets: unknown[] = [];
    const signer: TokenSigner = async (target) => {
      targets.push(target);
      return `token-${targets.length}`;
    };
    const db = createDb(dsqlUrl, { iamRegion: "eu-north-1", signer });
    const password = poolOptions(db).password as () => Promise<string>;
    expect(await password()).toBe("token-1");
    expect(await password()).toBe("token-2");
    expect(targets[0]).toEqual({ hostname: "abc.dsql.eu-north-1.on.aws", username: "ibbun_app", region: "eu-north-1" });
    expect(poolOptions(db).ssl).toEqual({ rejectUnauthorized: true });
    await db.$client.end();
  });

  it("with an IAM region, replaces a connection before DSQL closes it at one hour", async () => {
    const db = createDb(dsqlUrl, { iamRegion: "eu-north-1" });
    const lifetime = db.$client.options.maxLifetimeSeconds!;
    expect(lifetime).toBeGreaterThan(0);
    expect(lifetime).toBeLessThan(3600);
    await db.$client.end();
  });

  it.each([
    ["admin", "DbConnectAdmin"],
    ["ibbun_app", "DbConnect"],
  ])("signs %s in to DSQL with a %s token that expires in minutes", async (user, action) => {
    vi.stubEnv("AWS_ACCESS_KEY_ID", "test");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test");
    const db = createDb(`postgres://${user}@abc.dsql.eu-north-1.on.aws/postgres`, { iamRegion: "eu-north-1" });
    const token = new URL(`https://${await (poolOptions(db).password as () => Promise<string>)()}`);
    expect(token.hostname).toBe("abc.dsql.eu-north-1.on.aws");
    expect(token.searchParams.get("Action")).toBe(action);
    expect(Number(token.searchParams.get("X-Amz-Expires"))).toBeLessThanOrEqual(900);
    await db.$client.end();
  });

  it("with an IAM region, connects with the token even though the URL has no password", async () => {
    const db = createDb(dsqlUrl, { iamRegion: "eu-north-1", signer: async () => "token" });
    const client = new pg.Client(db.$client.options) as unknown as { password: () => Promise<string>; user: string; host: string; port: number; database: string };
    expect(await client.password()).toBe("token");
    expect([client.user, client.host, client.port, client.database]).toEqual(["ibbun_app", "abc.dsql.eu-north-1.on.aws", 5432, "postgres"]);
    await db.$client.end();
  });

  it.each([
    ["", 5432],
    [":6543", 6543],
  ])("with an IAM region, connects to the port in the URL %j or else 5432", async (inUrl, port) => {
    const db = createDb(`postgres://ibbun_app@abc.dsql.eu-north-1.on.aws${inUrl}/postgres`, { iamRegion: "eu-north-1" });
    expect(db.$client.options.port).toBe(port);
    await db.$client.end();
  });

  it("takes the IAM region from DATABASE_IAM_REGION", async () => {
    vi.stubEnv("DATABASE_IAM_REGION", "eu-central-1");
    const targets: { region: string }[] = [];
    const db = createDb("postgres://ibbun_app@h/postgres", { signer: async (target) => (targets.push(target), "t") });
    expect(await (poolOptions(db).password as () => Promise<string>)()).toBe("t");
    expect(targets[0]!.region).toBe("eu-central-1");
    const off = createDb("postgres://ibbun:ibbun@h/ibbun", { iamRegion: "" });
    expect(poolOptions(off).password).toBeUndefined();
    await Promise.all([db.$client.end(), off.$client.end()]);
  });

  it("without an IAM region, signs no token and keeps the URL's own password and TLS settings", async () => {
    vi.stubEnv("DATABASE_IAM_REGION", undefined);
    const db = createDb("postgres://ibbun:ibbun@localhost:5432/ibbun");
    expect(poolOptions(db).password).toBeUndefined();
    expect(poolOptions(db).ssl).toBeFalsy();
    await db.$client.end();
  });

  it("waits long enough for an idle cluster to wake", async () => {
    const db = createDb("postgres://ibbun:ibbun@localhost/ibbun");
    expect(db.$client.options.connectionTimeoutMillis).toBe(CONNECT_TIMEOUT_MS);
    expect(CONNECT_TIMEOUT_MS).toBeGreaterThanOrEqual(20_000);
    await db.$client.end();
  });

  it("sizes the pool from DATABASE_POOL_MAX, an explicit max winning", async () => {
    vi.stubEnv("DATABASE_POOL_MAX", "1");
    const fromEnv = createDb("postgres://x:x@localhost/x");
    const explicit = createDb("postgres://x:x@localhost/x", { max: 2 });
    expect([fromEnv.$client.options.max, explicit.$client.options.max]).toEqual([1, 2]);
    await Promise.all([fromEnv.$client.end(), explicit.$client.end()]);
    expect(() => createDb("postgres://x:x@localhost/x", { max: 0 })).toThrow(/pool max/);
    vi.stubEnv("DATABASE_POOL_MAX", "0");
    expect(() => createDb("postgres://x:x@localhost/x")).toThrow(/DATABASE_POOL_MAX/);
  });

  it.each(["", " ", "2.5", "-1", "101", "ten", "1e1", "07"])("rejects DATABASE_POOL_MAX=%j instead of falling back", (value) => {
    vi.stubEnv("DATABASE_POOL_MAX", value);
    expect(() => createDb("postgres://x:x@localhost/x")).toThrow(/DATABASE_POOL_MAX/);
  });

  it.each(["", " ", "eu_north_1", "EU-NORTH-1", "europe"])("rejects DATABASE_IAM_REGION=%j instead of turning IAM off", (value) => {
    vi.stubEnv("DATABASE_IAM_REGION", value);
    expect(() => createDb("postgres://x:x@localhost/x")).toThrow(/DATABASE_IAM_REGION/);
  });

  it.each(["", "localhost/x", "mysql://x@h/x", "postgres://h/a/b", `postgres://h/${"x".repeat(2100)}`])(
    "rejects the connection URL %j",
    (url) => {
      expect(() => createDb(url)).toThrow(/invalid database URL/);
    },
  );

  it.each([0, 1.5, 101, Number.NaN])("rejects the pool option max=%j", (max) => {
    expect(() => createDb("postgres://x:x@localhost/x", { max })).toThrow(/pool max/);
  });

  it("rejects a malformed iamRegion option", () => {
    expect(() => createDb("postgres://x:x@localhost/x", { iamRegion: "nowhere" })).toThrow(/iamRegion/);
  });

  it("defaults the pool to 10 when DATABASE_POOL_MAX is unset", async () => {
    vi.stubEnv("DATABASE_POOL_MAX", undefined);
    const db = createDb("postgres://x:x@localhost/x");
    expect(db.$client.options.max).toBe(10);
    await db.$client.end();
  });
});

describe("parseMigrateEnv", () => {
  const good = { DATABASE_URL: "postgres://admin@h/postgres" };
  const arn = "arn:aws:iam::123456789012:role/ibbun-showcase-api";

  it("takes the IAM role the app signs in with", () => {
    expect(parseMigrateEnv({ ...good, DATABASE_APP_ROLE_ARN: arn })).toEqual({ ...good, DATABASE_APP_ROLE_ARN: arn });
    expect(parseMigrateEnv(good)).toEqual(good);
  });

  it.each(["", "ibbun-api", "arn:aws:iam::123456789012:user/x", `${arn}' ; DROP ROLE ibbun_app; --`])("rejects DATABASE_APP_ROLE_ARN=%j", (value) => {
    expect(() => parseMigrateEnv({ ...good, DATABASE_APP_ROLE_ARN: value })).toThrow(/DATABASE_APP_ROLE_ARN/);
  });
});

describe("parseDbEnv", () => {
  const good = { DATABASE_URL: "postgres://u:p@h:5432/db" };

  it("returns the typed values of a well-formed environment, ignoring unrelated variables", () => {
    expect(parseDbEnv({ ...good, DATABASE_POOL_MAX: "2", DATABASE_IAM_REGION: "eu-north-1", PATH: "/bin" })).toEqual({
      ...good,
      DATABASE_POOL_MAX: 2,
      DATABASE_IAM_REGION: "eu-north-1",
    });
  });

  it.each([undefined, "", "   ", "http://h/db"])("rejects DATABASE_URL=%j with a message naming it", (value) => {
    expect(() => parseDbEnv({ DATABASE_URL: value })).toThrow(/invalid database configuration[\s\S]*DATABASE_URL/);
  });
});

describe("parseCliArgs", () => {
  it("accepts no arguments", () => {
    expect(() => parseCliArgs([])).not.toThrow();
  });

  it("rejects any argument, since migrate takes none", () => {
    expect(() => parseCliArgs(["--dry-run"])).toThrow(/no arguments/);
  });
});

describe("the app role", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });

  const asApp = async (statement: string) => {
    await db.$client.query("SET ROLE ibbun_app");
    try {
      return await db.$client.query(statement);
    } finally {
      await db.$client.query("RESET ROLE");
    }
  };

  it("refuses to run a migration whose schema is not a safe name", async () => {
    await expect(migrate(db.$client, [{ id: "x/1.sql", schema: 'a"; drop schema public; --', timestamp: "0", sql: "" }])).rejects.toThrow(/schema name/);
  });

  it("reads and writes the tables of every package, and cannot change the schema", async () => {
    const m = (id: string, schema: string, sql: string) => ({ id, schema, timestamp: "0", sql });
    const table = (name: string) => `CREATE TABLE ${name} (id bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) PRIMARY KEY, n int)`;
    await migrate(db.$client, [m("progress/1.sql", "progress", table("before"))]);
    await migrate(db.$client, [m("progress/1.sql", "progress", table("before")), m("cram/1.sql", "cram", table("after"))]);
    await asApp("INSERT INTO progress.before (n) VALUES (1)");
    await asApp("INSERT INTO cram.after (n) VALUES (2)");
    await asApp("UPDATE cram.after SET n = 3");
    expect((await asApp("SELECT n FROM cram.after")).rows).toEqual([{ n: 3 }]);
    await asApp("DELETE FROM progress.before");
    await expect(asApp("CREATE TABLE progress.sneaky (n int)")).rejects.toThrow(/permission denied/);
    await expect(asApp("DROP TABLE cram.after")).rejects.toThrow(/must be owner/);
    await expect(asApp("SELECT * FROM public.ibbun_migrations")).rejects.toThrow(/permission denied/);
  });
});
