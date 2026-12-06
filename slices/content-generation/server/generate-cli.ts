// `pnpm content:generate [--level N5] [--learner <id>] [--points 20] [--texts 10]`. Needs DATABASE_URL and JOBS_QUEUE_URL.
import { parseArgs } from "node:util";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { createDb } from "@ibbun/db";
import { createSqsJobsFromEnv } from "@ibbun/jobs";
import { nextLevel } from "./next-level.ts";
import { optionsOf, requestLevel } from "./request-level.ts";

const { values } = parseArgs({ options: { level: { type: "string" }, learner: { type: "string" }, points: { type: "string" }, texts: { type: "string" } } });

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const db = createDb(url, { max: 4 });
try {
  const auth = createAuthoring(db);
  // Without --level, the first level (N5 first) that is not yet studyable: a level finishes before the next starts.
  const level = values.level ?? (await nextLevel(auth));
  if (!level) {
    console.log("every level is studyable");
    process.exit(0);
  }
  console.log(`level ${level}`);
  const counts = await requestLevel({ auth, jobs: createSqsJobsFromEnv(process.env) }, optionsOf({ ...values, level }));
  for (const [kind, opened] of Object.entries(counts)) console.log(`${kind}: ${opened} opened`);
} finally {
  await db.$client.end();
}
// The SQS client's open sockets would keep a finished run from exiting.
process.exit(0);
