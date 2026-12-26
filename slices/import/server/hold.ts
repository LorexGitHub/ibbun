import { and, eq, gt, sql } from "drizzle-orm";
import { transaction, type Db, type Tx } from "@ibbun/db";
import { hold, holdBeat } from "../db/schema.ts";

export const HOLD_MS = 5 * 60_000;
export const BEAT_MS = 60_000;

const NAME = "content";

export type Holder = { machine: string; task: string };
export type Held = { transact<T>(work: (tx: Tx) => Promise<T>): Promise<T> };

type State = Holder & { token: number; since: Date; expiresAt: Date; live: boolean };

export class HoldTaken extends Error {
  constructor({ machine, task, since, expiresAt }: State) {
    super(`${task} is already running on ${machine}, since ${since.toISOString()}. Try again when it ends. If ${machine} crashed, its hold ends at ${expiresAt.toISOString()}.`);
  }
}

export class HoldLost extends Error {
  constructor(token: number, { machine, task, expiresAt, ...now }: State) {
    const cause = now.token === token ? `it expired at ${expiresAt.toISOString()}` : `${task} on ${machine} took over`;
    super(`This import no longer holds the content: ${cause}. It stopped before writing more. Run it again.`);
  }
}

const inMs = (ms: number) => sql`clock_timestamp() + ${ms} * interval '1 millisecond'`;
const unexpired = gt(holdBeat.expiresAt, sql`clock_timestamp()`);

const read = async (db: Db | Tx): Promise<State | undefined> => {
  const [state] = await db
    .select({ token: hold.token, machine: hold.machine, task: hold.task, since: hold.since, expiresAt: holdBeat.expiresAt, live: sql<boolean>`${unexpired}` })
    .from(hold)
    .innerJoin(holdBeat, eq(holdBeat.name, hold.name))
    .where(eq(hold.name, NAME));
  return state;
};

const lock = (tx: Tx) => tx.select({ token: hold.token }).from(hold).where(eq(hold.name, NAME)).for("update");

const refuseIfLive = (state: State | undefined) => {
  if (state?.live) throw new HoldTaken(state);
};

const acquire = async (db: Db, holder: Holder, holdMs: number): Promise<number> => {
  refuseIfLive(await read(db));
  return transaction(db, async (tx) => {
    await tx.insert(hold).values({ name: NAME, token: 0, ...holder, since: sql`clock_timestamp()` }).onConflictDoNothing();
    const [last] = await lock(tx);
    // why: a second statement, because the locking one can wait and then still sees the expiry from before the wait
    refuseIfLive(await read(tx));
    const token = last!.token + 1;
    const beat = { token, expiresAt: inMs(holdMs) };
    await tx.update(hold).set({ token, ...holder, since: sql`clock_timestamp()` }).where(eq(hold.name, NAME));
    await tx.insert(holdBeat).values({ name: NAME, ...beat }).onConflictDoUpdate({ target: holdBeat.name, set: beat });
    return token;
  });
};

const setExpiry = (db: Db, token: number, ms: number) =>
  db.update(holdBeat).set({ expiresAt: inMs(ms) }).where(and(eq(holdBeat.name, NAME), eq(holdBeat.token, token), unexpired));

const heldBy = (db: Db, token: number): Held => ({
  transact: (work) =>
    transaction(db, async (tx) => {
      await lock(tx);
      const state = (await read(tx))!;
      if (state.token !== token || !state.live) throw new HoldLost(token, state);
      return work(tx);
    }),
});

export const withHold = async <T>(db: Db, holder: Holder, work: (held: Held) => Promise<T>, { holdMs = HOLD_MS, beatMs = BEAT_MS } = {}): Promise<T> => {
  const token = await acquire(db, holder, holdMs);
  // why: a failed renewal needs no handling, because the next write checks the hold itself
  const beat = setInterval(() => void setExpiry(db, token, holdMs).catch(() => undefined), beatMs);
  try {
    return await work(heldBy(db, token));
  } finally {
    clearInterval(beat);
    await setExpiry(db, token, 0).catch(() => undefined);
  }
};
