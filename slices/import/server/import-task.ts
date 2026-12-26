import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { holdImport } from "./held-content.ts";
import { DEFAULT_RAW_DIR } from "./import-server.ts";
import { refreshes, refreshNow } from "./jobs.ts";
import { rawFilesAt } from "./raw-files.ts";
import { taskRequestFromEnv } from "./tasks.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`import-task takes no arguments except --online, got: ${rest.join(" ")}`);

const list = refreshes();
const [first, ...restDatasets] = list.map(({ source }) => source.dataset);
const { dataset, release } = taskRequestFromEnv(process.env, [first!, ...restDatasets]);
const { source } = list.find((r) => r.source.dataset === dataset)!;

const db = openDatabaseTarget(process.env, { online, max: 4, label: `import.${dataset}` });
const started = performance.now();
try {
  const raw = rawFilesAt(process.env.IMPORT_RAW_DIR ?? DEFAULT_RAW_DIR);
  await holdImport(db, `import.${dataset}`, ({ authoring, snapshots }) => refreshNow({ authoring, snapshots, raw }, source, release));
  console.info(`import.${dataset}: done in ${((performance.now() - started) / 1000).toFixed(1)} s`);
} finally {
  await db.$client.end();
}
