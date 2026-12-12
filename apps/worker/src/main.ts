import { collectMigrations, createDb, migrate, workspacePackageDirs } from "@ibbun/db";
import { createSqsJobsFromEnv } from "@ibbun/jobs";
import { resolve } from "node:path";
import { parseConfig } from "./config.ts";
import { startWorker } from "./worker.ts";
import { slices } from "./slices.generated.ts";

const { DATABASE_URL } = parseConfig(process.env);

const root = resolve(import.meta.dirname, "../../..");
const db = createDb(DATABASE_URL);
await migrate(db.$client, await collectMigrations(await workspacePackageDirs(root)));

const jobs = createSqsJobsFromEnv(process.env);
const names = await startWorker(jobs, slices, { db, sessions: { resolve: async () => null } });
console.log(`worker running ${names.length} job type(s)`);

const stop = async () => {
  await jobs.stop();
  await db.$client.end();
  process.exit();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
