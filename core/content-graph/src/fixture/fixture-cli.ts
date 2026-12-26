import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { createAuthoring } from "../authoring/index.ts";
import { loadN5Fixture } from "./load.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`seed:fixture takes no arguments except --online, got: ${rest.join(" ")}`);

const db = openDatabaseTarget(process.env, { online, max: 1, label: "seed:fixture" });
try {
  console.log(await loadN5Fixture(createAuthoring(db), process.env));
} finally {
  await db.$client.end();
}
