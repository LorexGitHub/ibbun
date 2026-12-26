import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { consoleAuthLog } from "./events.ts";
import { createLearners } from "./learners.ts";
import { grantSupervisor, seedAccounts } from "./seed.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
const [command, email, ...extra] = rest;
if (extra.length || (command !== "seed" && !(command === "grant-supervisor" && email)) || (command === "seed" && email))
  throw new Error("usage: learner-cli.ts [--online] seed | learner-cli.ts [--online] grant-supervisor <email>");

const db = openDatabaseTarget(process.env, { online, max: 1, label: `learner:${command}` });
const learners = createLearners(db, consoleAuthLog);
try {
  if (command === "seed") console.log((await seedAccounts(db, learners, process.env)).join("\n"));
  else if (email) await grantSupervisor(learners, email);
} finally {
  await db.$client.end();
}
