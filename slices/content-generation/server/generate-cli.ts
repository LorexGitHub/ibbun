import { parseArgs } from "node:util";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { createSqsJobsFromEnv } from "@ibbun/jobs";
import { nextLevel } from "./next-level.ts";
import { optionsOf, requestLevel } from "./request-level.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
const { values } = parseArgs({ args: rest, options: { level: { type: "string" }, learner: { type: "string" }, points: { type: "string" }, texts: { type: "string" } } });

const db = openDatabaseTarget(process.env, { online, max: 4, label: "content:generate" });
try {
  const auth = createAuthoring(db);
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
// why: the SQS client's open sockets would keep a finished run from exiting
process.exit(0);
