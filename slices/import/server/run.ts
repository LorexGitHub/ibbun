import type { Authoring, Counts, Dataset, Records, SnapshotOptions, SnapshotReport } from "@ibbun/content-graph/authoring";
import { diff, type Diff } from "./diff.ts";
import type { RawFiles } from "./raw-files.ts";
import { checksum, type Source } from "./source.ts";
import type { Snapshots } from "./snapshots.ts";

export type ImportDeps = { authoring: Authoring; snapshots: Snapshots; raw: RawFiles };

export type ImportOutcome = { upstreamVersion: string; report: SnapshotReport; diff: Diff };

const NOTHING: Diff = { added: [], changed: [], gone: [] };

const unchanged = (upstreamVersion: string, report: SnapshotReport): ImportOutcome => ({ upstreamVersion, report, diff: NOTHING });

const settled = async ({ authoring, snapshots }: ImportDeps, dataset: Dataset, upstreamVersion: string, release: boolean): Promise<ImportOutcome | null> => {
  const [applied] = await authoring.rows("importRun", { dataset, upstreamVersion, status: "applied" });
  if (applied && (await snapshots.version(dataset)) === upstreamVersion) {
    return unchanged(upstreamVersion, { importRunId: applied.id, status: "unchanged", counts: applied.counts as Counts, tripped: [] });
  }
  const interrupted = await authoring.rows("importRun", { dataset, upstreamVersion, status: "applying" });
  const [held] = release || interrupted.length ? [] : await authoring.rows("importRun", { dataset, upstreamVersion, status: "breaker tripped" });
  if (!held) return null;
  return unchanged(upstreamVersion, { importRunId: held.id, status: "breaker tripped", counts: held.counts as Counts, tripped: [] });
};

export const runImport = async <D extends Dataset>(deps: ImportDeps, source: Source<D>, options: SnapshotOptions = {}): Promise<ImportOutcome> => {
  const { authoring, snapshots, raw } = deps;
  const { dataset } = source;
  const upstreamVersion = await source.latest();
  const { release = false } = options;
  const done = await settled(deps, dataset, upstreamVersion, release);
  if (done) return done;

  const kept = await raw.read(dataset, upstreamVersion);
  const files = kept === null ? await source.download(upstreamVersion) : kept;
  await raw.keep(dataset, upstreamVersion, files);
  const records: Records[D][] = await source.parse(files);

  const latest = await snapshots.latest(dataset);
  const changes = diff(latest ? latest.records : [], records);
  const report = await authoring.applySnapshot(dataset, { upstreamVersion, checksum: checksum(files) }, records, options);

  // why: saved before the snapshot changes, so a run finished after an interruption still reports what it found
  if (!(await snapshots.diffs([report.importRunId])).has(report.importRunId)) await snapshots.saveDiff(report.importRunId, changes);
  if (report.status !== "breaker tripped") {
    const touched = new Set([...changes.added, ...changes.changed]);
    await snapshots.apply(dataset, upstreamVersion, { upserts: records.filter((r) => touched.has(r.key)), deletes: changes.gone });
  }
  return { upstreamVersion, report, diff: changes };
};
