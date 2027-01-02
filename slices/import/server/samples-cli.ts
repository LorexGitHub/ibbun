import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { applySampleStories, samplesLine } from "../sources/sample-stories/index.ts";
import { holdImport } from "./held-content.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`content:samples takes no arguments except --online, got: ${rest.join(" ")}`);

const db = openDatabaseTarget(process.env, { online, max: 4, label: "content:samples" });
try {
  const result = await holdImport(db, "pnpm content:samples", ({ transact }) => applySampleStories(transact));
  console.log(samplesLine(result));
  if (result.missing.length) process.exitCode = 1;
} finally {
  await db.$client.end();
}
