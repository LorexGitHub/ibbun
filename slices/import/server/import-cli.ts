import { openDatabaseTarget, splitOnlineFlag } from "@ibbun/db";
import { connectGrammarSeed } from "../sources/grammar-seed/connect.ts";
import { connectMatcherRuns } from "../sources/matcher-runs/connect.ts";
import { holdImport } from "./held-content.ts";
import { importEverything, timedSay } from "./import-all.ts";
import { DEFAULT_RAW_DIR } from "./import-server.ts";
import { refreshes } from "./jobs.ts";
import { rawFilesAt } from "./raw-files.ts";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`content:import takes no arguments except --online, got: ${rest.join(" ")}`);

const db = openDatabaseTarget(process.env, { online, max: 4, label: "content:import" });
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
