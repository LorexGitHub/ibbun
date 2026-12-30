import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { consoleAuthLog } from "./events.ts";
import { createLearners } from "./learners.ts";
import { createAccount, grantSupervisor, seedAccounts } from "./seed.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
const [command, email, ...extra] = rest;
const USAGE = "usage: learner-cli.ts [--online] seed | grant-supervisor <email> | create-account <email>";
const needsEmail = command === "grant-supervisor" || command === "create-account";
if (extra.length || (command !== "seed" && !needsEmail) || needsEmail !== Boolean(email)) throw new Error(USAGE);

const db = openDatabaseTarget(process.env, { online, max: 1, label: `learner:${command}` });
const learners = createLearners(db, consoleAuthLog);
try {
  if (command === "seed") console.log((await seedAccounts(db, learners, process.env)).join("\n"));
  else if (email && command === "grant-supervisor") await grantSupervisor(learners, email);
  else if (email) console.log(`password, shown only this once: ${await createAccount(db, learners, email)}`);
} finally {
  await db.$client.end();
}
