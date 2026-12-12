import { createFakeJobs, defineJob, handler } from "@ibbun/jobs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { ServerContext } from "@ibbun/slice";
import { startWorker } from "./worker.ts";

const ctx = { db: {}, sessions: { resolve: async () => null } } as unknown as ServerContext;

const Tick = defineJob("test.tick", z.strictObject({ n: z.number() }));

describe("startWorker", () => {
  it("starts the schedules a slice registers, and runs the job when it fires", async () => {
    const seen: number[] = [];
    const jobs = createFakeJobs();
    await startWorker(jobs, [
      {
        name: "clock",
        server: async () => ({ jobs: [handler(Tick, async ({ n }) => void seen.push(n), { cron: "0 6 * * 1", payload: { n: 7 } })] }),
      },
    ], ctx);
    expect(jobs.schedules()).toEqual(new Map([["test.tick", "0 6 * * 1"]]));
    await jobs.fire("test.tick");
    await jobs.drain();
    expect(seen).toEqual([7]);
  });
});

describe("startWorker schedules", () => {
  const start = (schedule: { cron: string; payload: unknown }) =>
    startWorker(createFakeJobs(), [{ name: "clock", server: async () => ({ jobs: [handler(Tick, async () => {}, schedule as never)] }) }], ctx);

  it.each(["", "   ", "every monday", "0 6 * *", "x".repeat(101)])("rejects the cron %j before anything is registered", async (cron) => {
    await expect(start({ cron, payload: { n: 1 } })).rejects.toThrow("invalid schedule for test.tick");
  });

  it("rejects a schedule payload that does not match the job contract", async () => {
    await expect(start({ cron: "0 6 * * 1", payload: { n: "1" } })).rejects.toThrow("invalid schedule payload for test.tick");
  });
});
