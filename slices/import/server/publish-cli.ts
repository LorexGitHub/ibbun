// `pnpm content:publish` copies approved content from the local Postgres to the showcase stage's Postgres.
// Run it again after any import or Approval Decision; a run with nothing new changes nothing (docs/adr/0017-showcase-stage-on-aws.md).
//   TARGET_DATABASE_URL        the Aurora URL (required). TARGET_DATABASE_IAM_REGION signs an IAM token for it instead of a password.
//   DATABASE_URL               the local database.
import { resolve } from "node:path";
import { collectMigrations, createDb, migrate, workspacePackageDirs } from "@ibbun/db";
import { required } from "../sources/grammar-seed/connect.ts";
import { copyContent } from "./publish.ts";

const sourceUrl = required(process.env, "DATABASE_URL");
const targetUrl = required(process.env, "TARGET_DATABASE_URL");

const source = createDb(sourceUrl, { max: 2, iamRegion: "" });
const target = createDb(targetUrl, { max: 2, iamRegion: process.env.TARGET_DATABASE_IAM_REGION ?? "" });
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
