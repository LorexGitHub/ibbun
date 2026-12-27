import { z } from "zod";
import { defineJob, handler, type JobHandler } from "@ibbun/jobs";
import type { Authoring, Dataset } from "@ibbun/content-graph/authoring";
import { createSudachiNlp } from "@ibbun/nlp";
import { patient, type Fetch } from "../sources/release.ts";
import { jmdictSource } from "../sources/jmdict/index.ts";
import { kanjidicSource } from "../sources/kanjidic2/index.ts";
import { tatoebaSource } from "../sources/tatoeba/index.ts";
import { tanosSource } from "../sources/tanos-kanji/index.ts";
import { yomitanSource } from "../sources/yomitan-jlpt-vocab/index.ts";
import { runImport, type ImportDeps } from "./run.ts";
import { monthlyRefreshDue } from "./schedule.ts";
import type { Source } from "./source.ts";
import { checkStaleness, liveRun } from "./staleness.ts";
import type { Home, ImportTasks } from "./tasks.ts";

export const RefreshPayload = z.strictObject({ scheduled: z.boolean().optional(), release: z.boolean().optional() });

export const refreshJob = (dataset: Dataset) => defineJob(`import.${dataset}`, RefreshPayload);
export const StalenessCheck = defineJob("import.staleness", z.strictObject({}));

export type Refresh = { source: Source; cron: string; monthly: boolean; home: Home };

export const refreshes = ({ SUDACHI_URL = "http://localhost:8000" }: { SUDACHI_URL?: string } = process.env, download: Fetch = patient(fetch)): Refresh[] => [
  // JMdict: the EDRDG licence wants a refresh at least monthly, so the first Monday, retried daily until it lands.
  { source: jmdictSource(download) as Source, cron: "0 12 * * *", monthly: true, home: "fargate" },
  // KANJIDIC2 and KRADFILE: the same licence and release as JMdict, so the same schedule.
  { source: kanjidicSource(download) as Source, cron: "0 12 * * *", monthly: true, home: "lambda" },
  { source: tatoebaSource(createSudachiNlp({ url: SUDACHI_URL }), download) as Source, cron: "0 12 * * 6,0", monthly: false, home: "fargate" },
  { source: yomitanSource(download) as Source, cron: "0 8 * * 1", monthly: false, home: "lambda" },
  { source: tanosSource() as Source, cron: "0 13 * * *", monthly: false, home: "lambda" },
];

const DAILY_STALENESS_CHECK = "0 7 * * *";

export const refreshNow = async (deps: ImportDeps, source: Source, release: boolean): Promise<void> => {
  const { report } = await runImport(deps, source, { release });
  report.notes?.forEach((note) => console.info(`import.${source.dataset}: ${note}`));
};

export type ImportJobDeps = {
  authoring: Authoring;
  exclusively: (task: string, work: (deps: ImportDeps) => Promise<void>) => Promise<void>;
};

export type ImportJobOptions = {
  now?: () => Date;
  tasks?: ImportTasks | null;
};

export const importJobs = ({ authoring, exclusively }: ImportJobDeps, list: Refresh[], { now = () => new Date(), tasks = null }: ImportJobOptions = {}): JobHandler[] => {
  const refresh = ({ source, cron, monthly, home }: Refresh) =>
    handler(
      refreshJob(source.dataset),
      async ({ scheduled = false, release = false }) => {
        if (scheduled && monthly) {
          const live = await liveRun(authoring, source.dataset);
          const interrupted = await authoring.rows("importRun", { dataset: source.dataset, status: "applying" });
          if (!interrupted.length && !monthlyRefreshDue(now(), live ? live.appliedAt : null)) return;
        }
        if (home === "fargate" && tasks) {
          console.info(`import.${source.dataset}: Fargate task ${await tasks.start({ dataset: source.dataset, release })}`);
          return;
        }
        await exclusively(`import.${source.dataset}`, (deps) => refreshNow(deps, source, release));
      },
      { cron, payload: { scheduled: true } },
    );
  const staleness = handler(StalenessCheck, async () => void (await checkStaleness(authoring, now())), { cron: DAILY_STALENESS_CHECK, payload: {} });
  return [...list.map(refresh), staleness];
};
