import { createDb } from "@ibbun/db";
import { connectGrammarSeed } from "../sources/grammar-seed/connect.ts";
import { connectMatcherRuns } from "../sources/matcher-runs/connect.ts";
import { holdImport } from "./held-content.ts";
import { importEverything, timedSay } from "./import-all.ts";
import { DEFAULT_RAW_DIR } from "./import-server.ts";
import { refreshes } from "./jobs.ts";
import { rawFilesAt } from "./raw-files.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const db = createDb(url, { max: 4 });
try {
  await holdImport(db, "pnpm content:import", ({ authoring, transact, snapshots, levels }) =>
    importEverything(
      {
        imports: { authoring, snapshots, raw: rawFilesAt(process.env.IMPORT_RAW_DIR ?? DEFAULT_RAW_DIR) },
        refreshes: refreshes(),
        grammarSeed: connectGrammarSeed({ authoring, transact }, process.env),
        matcherRuns: connectMatcherRuns({ authoring }, process.env),
        levels,
      },
      timedSay((line) => console.log(line), () => performance.now()),
    ),
  );
} finally {
  await db.$client.end();
}
process.exit(0);
