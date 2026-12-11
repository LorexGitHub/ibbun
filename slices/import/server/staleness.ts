import type { Authoring, Dataset } from "@ibbun/content-graph/authoring";
import { ageInDays, isStale } from "./schedule.ts";

export const EDRDG_DATASETS: Dataset[] = ["jmdict", "kanjidic"];

type Alarm = { dataset: string };

export const liveRun = async (authoring: Authoring, dataset: Dataset) =>
  (await authoring.rows("importRun", { dataset, status: "applied" }))
    .filter((r) => r.appliedAt)
    .sort((a, b) => b.appliedAt!.getTime() - a.appliedAt!.getTime())[0];

export const checkStaleness = async (authoring: Authoring, now: Date): Promise<Dataset[]> => {
  const alarms = await authoring.queue({ reason: "staleness alarm" });
  const stale: Dataset[] = [];
  for (const dataset of EDRDG_DATASETS) {
    const live = await liveRun(authoring, dataset);
    const open = alarms.filter((a) => (a.detail as Alarm | null)?.dataset === dataset);
    if (live && isStale(live.appliedAt!, now)) {
      stale.push(dataset);
      if (!open.length) await authoring.enqueue({ reason: "staleness alarm", importRunId: live.id, detail: { dataset, upstreamVersion: live.upstreamVersion, days: ageInDays(live.appliedAt!, now) } });
    } else for (const alarm of open) await authoring.resolve(alarm.id);
  }
  return stale;
};
