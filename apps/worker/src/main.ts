import { claimDatabaseTarget, collectMigrations, createDb, migrate, splitOnlineFlag, workspacePackageDirs } from "@ibbun/db";
import { createSqsJobsFromEnv } from "@ibbun/jobs";
import { resolve } from "node:path";
import { parseConfig } from "./config.ts";
import { startWorker } from "./worker.ts";
import { slices } from "./slices.generated.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`worker takes no arguments except --online, got: ${rest.join(" ")}`);
const { DATABASE_URL } = parseConfig(process.env);
claimDatabaseTarget(process.env, { online, label: "worker" });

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
