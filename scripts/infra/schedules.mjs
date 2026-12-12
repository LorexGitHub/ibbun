import { databaseUrl } from "./input.ts";
import { eventBridgeCron } from "./cron.ts";
import { createDb } from "../../platform/db/src/index.ts";
import { slices } from "../../apps/worker/src/slices.generated.ts";
import { startWorker } from "../../apps/worker/src/worker.ts";

export const scheduledJobs = async () => {
  const found = [];
  const recorder = {
    enqueue: async () => {},
    work: async () => {},
    stop: async () => {},
    schedule: async (contract, cron, payload) => {
      eventBridgeCron(cron);
      found.push({ name: contract.name, cron, payload: contract.payload.parse(payload) });
    },
  };
  // why: some slices read DATABASE_URL while they load, and none connects until its first query.
  const url = (process.env.DATABASE_URL = databaseUrl(process.env));
  const db = createDb(url, { max: 1 });
  try {
    await startWorker(recorder, slices, { db, sessions: { resolve: async () => null } });
  } finally {
    await db.$client.end();
  }
  return found;
};
