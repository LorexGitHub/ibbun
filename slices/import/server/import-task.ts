import { createDb } from "@ibbun/db";
import { holdImport } from "./held-content.ts";
import { DEFAULT_RAW_DIR } from "./import-server.ts";
import { refreshes, refreshNow } from "./jobs.ts";
import { rawFilesAt } from "./raw-files.ts";
import { taskRequestFromEnv } from "./tasks.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const list = refreshes();
const [first, ...rest] = list.map(({ source }) => source.dataset);
const { dataset, release } = taskRequestFromEnv(process.env, [first!, ...rest]);
const { source } = list.find((r) => r.source.dataset === dataset)!;

const db = createDb(url, { max: 4 });
const started = performance.now();
try {
  const raw = rawFilesAt(process.env.IMPORT_RAW_DIR ?? DEFAULT_RAW_DIR);
  await holdImport(db, `import.${dataset}`, ({ authoring, snapshots }) => refreshNow({ authoring, snapshots, raw }, source, release));
  console.info(`import.${dataset}: done in ${((performance.now() - started) / 1000).toFixed(1)} s`);
} finally {
  await db.$client.end();
}
