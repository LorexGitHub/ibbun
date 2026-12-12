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
