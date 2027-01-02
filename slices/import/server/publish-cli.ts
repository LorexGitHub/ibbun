import { resolve } from "node:path";
import {
  announceDatabaseTarget,
  collectMigrations,
  createDb,
  resolveDatabaseTarget,
  splitOnlineFlag,
  workspacePackageDirs,
} from "@ibbun/db";
import { publishContent } from "./publish.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`content:publish takes no arguments except --online, got: ${rest.join(" ")}`);

const sourceTarget = resolveDatabaseTarget(process.env, { online: false, urlVar: "DATABASE_URL" });
const targetTarget = resolveDatabaseTarget(process.env, {
  online,
  urlVar: "TARGET_DATABASE_URL",
  iamRegionVar: "TARGET_DATABASE_IAM_REGION",
});
announceDatabaseTarget(sourceTarget, "publish source");
announceDatabaseTarget(targetTarget, "publish target");

const source = createDb(sourceTarget.url, { max: 2, iamRegion: "" });
const target = createDb(targetTarget.url, { max: 2, iamRegion: targetTarget.iamRegion ?? "" });
try {
  const root = resolve(import.meta.dirname, "../../..");
  const migrations = await collectMigrations(await workspacePackageDirs(root));
  const { migrated, tables } = await publishContent(source.$client, target.$client, migrations);
  console.log(migrated.length ? `target migrated: ${migrated.length} migrations` : "target schema is up to date");
  for (const t of tables) console.log(`${t.table.padEnd(30)} ${String(t.copied).padStart(7)} approved, ${String(t.changed).padStart(7)} changed`);
} finally {
  await Promise.all([source.$client.end(), target.$client.end()]);
}
process.exit(0);
