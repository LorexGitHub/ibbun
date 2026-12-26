import { Hono } from "hono";
import type { ServerContext, ServerPart } from "@ibbun/slice";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { connectGrammarSeed } from "../sources/grammar-seed/connect.ts";
import { GrammarSeed, grammarSeedJob, type GrammarSeedDeps } from "../sources/grammar-seed/index.ts";
import { connectMatcherRuns } from "../sources/matcher-runs/connect.ts";
import { MatcherRuns, matcherRunsJob, type MatcherRunsDeps } from "../sources/matcher-runs/index.ts";
import { importApi } from "./report-api.ts";
import { holdImport, type ImportContent } from "./held-content.ts";
import { importJobs, refreshes, type Refresh } from "./jobs.ts";
import { rawFilesAt } from "./raw-files.ts";
import { postgresSnapshots } from "./snapshots.ts";
import { importTasksFromEnv, type ImportTasks } from "./tasks.ts";

export const DEFAULT_RAW_DIR = "./data/import-raw";

export const createImportServer = ({ db, sessions }: ServerContext, options: { rawDir: string; refreshes: Refresh[]; tasks?: ImportTasks | null; grammarSeed?: (content: ImportContent) => GrammarSeedDeps; matcherRuns?: (content: ImportContent) => MatcherRunsDeps }): ServerPart => {
  const authoring = createAuthoring(db);
  const snapshots = postgresSnapshots(db);
  const raw = rawFilesAt(options.rawDir);
  const { grammarSeed, matcherRuns } = options;
  const jobs = [
    ...importJobs({ authoring, exclusively: (task, work) => holdImport(db, task, (content) => work({ ...content, raw })) }, options.refreshes, { tasks: options.tasks }),
    ...(grammarSeed ? [grammarSeedJob((work) => holdImport(db, GrammarSeed.name, (content) => work(grammarSeed(content))))] : []),
    ...(matcherRuns ? [matcherRunsJob((work) => holdImport(db, MatcherRuns.name, (content) => work(matcherRuns(content))))] : []),
  ];
  return { jobs, api: new Hono().route("/", importApi({ authoring, snapshots, sessions })) };
};

export default async (context: ServerContext): Promise<ServerPart> =>
  createImportServer(context, {
    rawDir: process.env.IMPORT_RAW_DIR ?? DEFAULT_RAW_DIR,
    refreshes: refreshes(),
    tasks: importTasksFromEnv(process.env),
    grammarSeed: (content) => connectGrammarSeed(content, process.env),
    matcherRuns: (content) => connectMatcherRuns(content, process.env),
  });
