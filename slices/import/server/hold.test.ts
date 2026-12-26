import { resolve as path } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { collectMigrations, createDb, migrate, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { snapshot } from "../db/schema.ts";
import { BEAT_MS, HoldLost, HoldTaken, HOLD_MS, withHold, type Held } from "./hold.ts";

const LAPTOP = { machine: "laptop", task: "content:import" };
const PC = { machine: "pc", task: "import.tatoeba" };
const NO_BEAT = 60_000;

const gate = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
};

let pg: TestPostgres;
let db: Db;
beforeAll(async () => {
  pg = await startTestPostgres();
  db = createDb(pg.url, { max: 1 });
  await migrate(db.$client, await collectMigrations([path(import.meta.dirname, "..")]));
});
afterAll(async () => {
  await db.$client.end();
  await pg.stop();
});
beforeEach(async () => {
  await db.$client.query("DELETE FROM import.hold_beat");
  await db.$client.query("DELETE FROM import.hold");
  await db.$client.query("DELETE FROM import.snapshot");
});

const write = (held: Held, dataset: string) => held.transact(async (tx) => void (await tx.insert(snapshot).values({ dataset, upstreamVersion: "v1" })));
const written = async () => (await db.select().from(snapshot)).map((row) => row.dataset).sort();

describe("the Import Hold", () => {
  it("lets the holder write, and is free again when the work ends", async () => {
    expect(await withHold(db, LAPTOP, async (held) => (await write(held, "one"), "done"))).toBe("done");
    await withHold(db, PC, (held) => write(held, "two"));
    expect(await written()).toEqual(["one", "two"]);
  });

  it("gives each new holder the next number, from 1", async () => {
    const number = async () => (await db.$client.query("SELECT hold.token, hold_beat.token AS beat FROM import.hold JOIN import.hold_beat USING (name)")).rows[0];
    const numbers = [];
    for (const holder of [LAPTOP, PC, LAPTOP]) numbers.push(await withHold(db, holder, number));
    expect(numbers).toEqual([1, 2, 3].map((token) => ({ token, beat: token })));
  });

  it("is free again when the work fails, and passes the failure on", async () => {
    await expect(withHold(db, LAPTOP, async () => Promise.reject(new Error("bad file")))).rejects.toThrow("bad file");
    expect(await withHold(db, PC, async () => "started")).toBe("started");
  });

  it("refuses a second import, naming the machine and the task, and runs none of it", async () => {
    let ran = false;
    const second = withHold(db, LAPTOP, () => withHold(db, PC, async () => void (ran = true)));
    await expect(second).rejects.toThrow(HoldTaken);
    await expect(withHold(db, LAPTOP, () => withHold(db, PC, async () => {}))).rejects.toThrow(/^content:import is already running on laptop, since \S+Z\. Try again when it ends\. If laptop crashed, its hold ends at \S+Z\.$/);
    expect(ran).toBe(false);
  });

  it("refuses a second import from the same machine", async () => {
    await expect(withHold(db, LAPTOP, () => withHold(db, LAPTOP, async () => {}))).rejects.toThrow(HoldTaken);
  });

  it("expires when its machine stops renewing it", async () => {
    await withHold(
      db,
      LAPTOP,
      async (crashed) => {
        await sleep(300);
        await withHold(db, PC, async (held) => {
          await write(held, "pc");
          await expect(write(crashed, "laptop")).rejects.toThrow("import.tatoeba on pc took over");
        });
      },
      { holdMs: 200, beatMs: NO_BEAT },
    );
    expect(await written()).toEqual(["pc"]);
  });

  it("does not let a machine that lost the hold end the next machine's hold", async () => {
    const pcRuns = gate<Held>();
    const pcEnds = gate<void>();
    let pc: Promise<void> | undefined;
    await withHold(
      db,
      LAPTOP,
      async () => {
        await sleep(300);
        pc = withHold(db, PC, async (held) => (pcRuns.resolve(held), pcEnds.promise));
        await pcRuns.promise;
      },
      { holdMs: 200, beatMs: NO_BEAT },
    );
    await expect(withHold(db, LAPTOP, async () => {})).rejects.toThrow("already running on pc");
    pcEnds.resolve();
    await pc;
  });

  it("stops a slow machine once its hold expired, even when no other machine took over", async () => {
    const slow = withHold(db, LAPTOP, async (held) => (await sleep(300), write(held, "late")), { holdMs: 200, beatMs: NO_BEAT });
    await expect(slow).rejects.toThrow(HoldLost);
    await expect(slow).rejects.toThrow(/expired at \S+Z/);
    expect(await written()).toEqual([]);
  });

  it("does not come back to life when a renewal arrives after it expired", async () => {
    const slow = withHold(db, LAPTOP, async (held) => (await sleep(700), write(held, "late")), { holdMs: 400, beatMs: 500 });
    await expect(slow).rejects.toThrow(HoldLost);
    expect(await written()).toEqual([]);
  });

  it("refuses a write made after the hold was given back", async () => {
    let leaked: Held | undefined;
    await withHold(db, LAPTOP, async (held) => void (leaked = held));
    await expect(write(leaked!, "leaked")).rejects.toThrow(HoldLost);
    expect(await written()).toEqual([]);
  });

  it("lasts longer than its time limit while the machine renews it", async () => {
    await withHold(
      db,
      LAPTOP,
      async (held) => {
        await sleep(1200);
        await expect(withHold(db, PC, async () => {})).rejects.toThrow(HoldTaken);
        await write(held, "long");
      },
      { holdMs: 600, beatMs: 100 },
    );
    expect(await written()).toEqual(["long"]);
  });

  it("renews several times before it would expire", () => {
    expect([HOLD_MS, BEAT_MS]).toEqual([300_000, 60_000]);
  });
});

describe.runIf(process.env.TEST_DATABASE_URL)("the Import Hold, between two machines on a real Postgres", () => {
  let laptop: Db;
  let pc: Db;
  beforeEach(() => {
    laptop = createDb(pg.url, { max: 4 });
    pc = createDb(pg.url, { max: 4 });
  });
  afterEach(async () => {
    await laptop.$client.end();
    await pc.$client.end();
  });

  it("goes to exactly one of two machines that start together, every time", async () => {
    for (let round = 0; round < 25; round++) {
      const end = gate<void>();
      let running = 0;
      const attempt = (machine: Db, holder: typeof PC) =>
        withHold(machine, holder, async () => (running++, end.promise)).then(
          () => "ran",
          (error: unknown) => (end.resolve(), error),
        );
      const results = await Promise.all([attempt(laptop, LAPTOP), attempt(pc, PC)]);
      expect(running).toBe(1);
      expect(results.filter((r) => r === "ran")).toHaveLength(1);
      expect(results.filter((r) => r instanceof HoldTaken)).toHaveLength(1);
    }
  });

  it("goes to exactly one of two machines that find it expired together", async () => {
    for (let round = 0; round < 25; round++) {
      await db.$client.query("UPDATE import.hold_beat SET expires_at = now() - interval '1 second'");
      const end = gate<void>();
      const attempt = (machine: Db, holder: typeof PC) =>
        withHold(machine, holder, () => end.promise).then(
          () => "ran",
          (error: unknown) => (end.resolve(), error),
        );
      const results = await Promise.all([attempt(laptop, LAPTOP), attempt(pc, PC)]);
      expect(results.filter((r) => r === "ran")).toHaveLength(1);
      expect(results.filter((r) => r instanceof HoldTaken)).toHaveLength(1);
    }
  });

  it("lets a write that began in time finish before another machine takes over, and stops the next one", async () => {
    const order: string[] = [];
    let takeover: Promise<unknown> | undefined;
    await withHold(
      laptop,
      LAPTOP,
      async (held) => {
        await held.transact(async (tx) => {
          await tx.insert(snapshot).values({ dataset: "in time", upstreamVersion: "v1" });
          await sleep(400);
          takeover = withHold(pc, PC, async () => void order.push(`pc sees ${await written()}`));
          await sleep(300);
          order.push("laptop commits");
        });
        await takeover;
        await expect(write(held, "too late")).rejects.toThrow(HoldLost);
      },
      { holdMs: 300, beatMs: NO_BEAT },
    );
    expect(order).toEqual(["laptop commits", "pc sees in time"]);
    expect(await written()).toEqual(["in time"]);
  });

  it("renews during one long write, and still refuses the other machine at once", async () => {
    await withHold(
      laptop,
      LAPTOP,
      async (held) => {
        await held.transact(async (tx) => {
          await tx.insert(snapshot).values({ dataset: "first", upstreamVersion: "v1" });
          await sleep(1200);
          const asked = performance.now();
          await expect(withHold(pc, PC, async () => {})).rejects.toThrow(HoldTaken);
          expect(performance.now() - asked).toBeLessThan(400);
        });
        await write(held, "second");
      },
      { holdMs: 600, beatMs: 100 },
    );
    expect(await written()).toEqual(["first", "second"]);
  });
});
