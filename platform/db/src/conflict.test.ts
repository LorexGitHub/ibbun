import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_ATTEMPTS } from "./conflict.ts";
import { createDb, transaction, type Db, type Tx } from "./index.ts";
import { startTestPostgres, type TestPostgres } from "./testing.ts";

const raise = (code: string) => sql.raw(`DO $$ BEGIN RAISE EXCEPTION 'told to fail' USING ERRCODE = '${code}'; END $$`);

describe("a conflict, SQLSTATE 40001", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: process.env.TEST_DATABASE_URL ? 4 : 1 });
    await db.execute(sql`CREATE TABLE counter (id int PRIMARY KEY, n int NOT NULL)`);
    await db.execute(sql`CREATE SEQUENCE tries`);
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });
  beforeEach(async () => {
    await db.execute(sql`DELETE FROM counter`);
    await db.execute(sql`INSERT INTO counter VALUES (1, 0)`);
    await db.execute(sql`ALTER SEQUENCE tries RESTART`);
  });

  const count = async () => (await db.execute<{ n: number }>(sql`SELECT n FROM counter WHERE id = 1`)).rows[0]!.n;
  const add = (tx: Tx) => tx.execute(sql`UPDATE counter SET n = n + 1 WHERE id = 1`);

  const failing = (code: string, times: number) => {
    const state = { runs: 0 };
    const work = async (tx: Tx) => {
      state.runs++;
      await add(tx);
      if (state.runs <= times) await tx.execute(raise(code));
      return "done";
    };
    return { state, work };
  };

  it("runs the whole transaction again, and applies it once", async () => {
    const { state, work } = failing("40001", 2);
    expect(await transaction(db, work)).toBe("done");
    expect([state.runs, await count()]).toEqual([3, 1]);
  });

  it("gives up after the last attempt with the conflict itself, and applies nothing", async () => {
    const { state, work } = failing("40001", Infinity);
    await expect(transaction(db, work)).rejects.toMatchObject({ cause: { code: "40001" } });
    expect([state.runs, await count()]).toEqual([CONFLICT_ATTEMPTS, 0]);
  });

  it("does not repeat a transaction that failed for another reason", async () => {
    const { state, work } = failing("23505", Infinity);
    await expect(transaction(db, work)).rejects.toMatchObject({ cause: { code: "23505" } });
    expect([state.runs, await count()]).toEqual([1, 0]);
  });

  it("repeats the outer transaction, not a nested one on its own", async () => {
    let [outer, inner] = [0, 0];
    await transaction(db, async (tx) => {
      outer++;
      await transaction(tx, async (nested) => {
        inner++;
        await add(nested);
        if (inner === 1) await nested.execute(raise("40001"));
      });
    });
    expect([outer, inner, await count()]).toEqual([2, 2, 1]);
  });

  it("repeats a single query outside a transaction", async () => {
    await db.execute(sql.raw(`CREATE OR REPLACE FUNCTION flaky() RETURNS int LANGUAGE plpgsql AS $$
      BEGIN IF nextval('tries') < 3 THEN RAISE EXCEPTION 'conflict' USING ERRCODE = '40001'; END IF; RETURN 7; END $$`));
    await db.execute(sql`UPDATE counter SET n = flaky()`);
    expect(await count()).toBe(7);
  });

  it.runIf(process.env.TEST_DATABASE_URL)("loses no update when transactions really clash", async () => {
    await Promise.all(
      Array.from({ length: 3 }, () =>
        transaction(db, async (tx) => {
          await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
          const { rows } = await tx.execute<{ n: number }>(sql`SELECT n FROM counter WHERE id = 1`);
          await tx.execute(sql`SELECT pg_sleep(0.05)`);
          await tx.execute(sql`UPDATE counter SET n = ${rows[0]!.n + 1} WHERE id = 1`);
        }),
      ),
    );
    expect(await count()).toBe(3);
  });
});
