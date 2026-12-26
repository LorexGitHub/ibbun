import { resolve } from "node:path";
import { collectMigrations, workspacePackageDirs } from "./collect.ts";
import { parseCliArgs, parseMigrateEnv } from "./env.ts";
import { migrate } from "./migrate.ts";
import { openDatabaseTarget, splitOnlineFlag } from "./target.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
parseCliArgs(rest);
const { DATABASE_APP_ROLE_ARN: appRoleArn } = parseMigrateEnv(process.env);
const db = openDatabaseTarget(process.env, { online, max: 2, label: "migrate" });

const root = resolve(import.meta.dirname, "../../..");
try {
  const applied = await migrate(db.$client, await collectMigrations(await workspacePackageDirs(root)), { appRoleArn });
  console.log(applied.length ? `applied:\n${applied.join("\n")}` : "database is up to date");
} finally {
  await db.$client.end();
}
