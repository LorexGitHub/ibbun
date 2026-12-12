import type { z } from "zod";
import { assertCron, type JobContract, type JobHandler, type Jobs } from "./contract.ts";
import { decodeBody, messageBody } from "./records.ts";

export interface FakeJobs extends Jobs {
  drain(): Promise<void>;
  pending(): string[];
  schedules(): Map<string, string>;
  fire(name: string): Promise<void>;
}

type Queued = { readonly name: string; readonly body: string };

export const createFakeJobs = (): FakeJobs => {
  const handlers = new Map<string, JobHandler>();
  let queue: Queued[] = [];
  const scheduled = new Map<string, { contract: JobContract; cron: string; body: string }>();

  return {
    async enqueue<S extends z.ZodType>(contract: JobContract<S>, payload: z.input<S>) {
      queue.push({ name: contract.name, body: messageBody(contract, payload) });
    },
    async schedule<S extends z.ZodType>(contract: JobContract<S>, cron: string, payload: z.input<S>) {
      assertCron(cron);
      scheduled.set(contract.name, { contract, cron, body: messageBody(contract, payload) });
    },
    schedules: () => new Map([...scheduled].map(([name, s]) => [name, s.cron])),
    async fire(name) {
      const s = scheduled.get(name);
      if (!s) throw new Error(`no schedule for ${name}`);
      queue.push({ name, body: s.body });
    },
    async work(list) {
      for (const h of list) handlers.set(h.contract.name, h);
    },
    async stop() {
      handlers.clear();
    },
    async drain() {
      for (;;) {
        const next = queue.find((job) => handlers.has(job.name));
        if (!next) return;
        queue = queue.filter((job) => job !== next);
        const { handler, payload } = decodeBody(handlers, next.body);
        await handler.handle(payload);
      }
    },
    pending: () => queue.map((job) => job.name),
  };
};
