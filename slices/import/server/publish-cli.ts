import { resolve } from "node:path";
import {
  announceDatabaseTarget,
  collectMigrations,
  createDb,
  migrate,
  resolveDatabaseTarget,
  splitOnlineFlag,
  workspacePackageDirs,
} from "@ibbun/db";
import { copyContent } from "./publish.ts";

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
  const applied = await migrate(target.$client, await collectMigrations(await workspacePackageDirs(root)));
  console.log(applied.length ? `target migrated: ${applied.length} migrations` : "target schema is up to date");

  const content = await copyContent(source.$client, target.$client);
  for (const t of content.tables) console.log(`${t.table.padEnd(30)} ${String(t.copied).padStart(7)} approved, ${String(t.changed).padStart(7)} changed`);
} finally {
  await Promise.all([source.$client.end(), target.$client.end()]);
}
process.exit(0);
