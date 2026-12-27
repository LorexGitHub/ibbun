import { VERSIONED_TABLES } from "../../input.ts";
import type { Clock } from "../authoring.ts";
import { rules } from "../authoring.ts";
import type { Store } from "../store.ts";
import { kanjidic, tatoeba, unidic, yomitan } from "./datasets.ts";
import { jmdict } from "./jmdict.ts";
import { wiktionary } from "./wiktionary.ts";
import { tripped } from "./match.ts";
import { metered, STEP_ROWS } from "./meter.ts";
import { previewStore } from "./preview.ts";
import { runContext, type RunCtx, type Shared } from "./run.ts";
import { tanos } from "./tanos.ts";
import { COUNT_KEYS, DEFAULT_BREAKER, type Counts, type Dataset, type Records, type Run, type SnapshotOptions, type SnapshotReport } from "./types.ts";

type Rules<R> = {
  add: (ctx: RunCtx, record: R) => Promise<string | null>;
  change: (ctx: RunCtx, id: string, record: R) => Promise<boolean>;
  prepare?: (ctx: RunCtx, id: string, record: R, limit: number) => Promise<boolean>;
  retire: (ctx: RunCtx, id: string, surviving: R[], idOf: (key: string) => string) => Promise<void>;
};

const RULES: { [D in Dataset]: Rules<Records[D]> } = { jmdict, kanjidic, tatoeba, tanos, yomitan, "wiktionary-ja": wiktionary, unidic };

const DEPENDS_ON: Partial<Record<Dataset, Dataset>> = { tatoeba: "jmdict", yomitan: "jmdict", "wiktionary-ja": "jmdict", unidic: "jmdict", tanos: "kanjidic" };

const isLive = async (ctx: RunCtx, dataset: Dataset, id: string) => {
  if (dataset === "kanjidic") return (await ctx.tx.rows("kanji", { id })).length > 0;
  if (dataset === "tanos") return (await ctx.tx.rows("kanji", { id }))[0]?.level != null;
  const table = { tatoeba: "sentence", "wiktionary-ja": "japaneseExplanation", yomitan: "levelCandidate", unidic: "wordReading", jmdict: "word" } as const;
  const [row] = await ctx.tx.rows(table[dataset], { id });
  return row !== undefined && !row.retired;
};

type Unit<R> = { record: R } | { gone: string };

type Work<D extends Dataset> = { dataset: D; records: Records[D][]; units: Unit<Records[D]>[]; ids: ReadonlyMap<string, string> };

const workOf = async <D extends Dataset>(s: Store, dataset: D, records: Records[D][]): Promise<Work<D>> => {
  const ids = new Map((await s.rows("sourceKey", { dataset })).map((k) => [k.upstreamKey, k.recordId]));
  const present = new Set(records.map((r) => r.key));
  const gone = [...ids.keys()].filter((key) => !present.has(key)).sort();
  return { dataset, records, ids, units: [...records.map((record) => ({ record })), ...gone.map((key) => ({ gone: key }))] };
};

const applyUnit = async <D extends Dataset>(ctx: RunCtx, { dataset, records, ids }: Work<D>, added: Map<string, string>, unit: Unit<Records[D]>) => {
  const rule = RULES[dataset] as Rules<Records[D]>;
  const idOf = (key: string) => (added.get(key) || ids.get(key))!;
  if ("gone" in unit) {
    if (await isLive(ctx, dataset, idOf(unit.gone))) await rule.retire(ctx, idOf(unit.gone), records, idOf);
    return;
  }
  if (idOf(unit.record.key) === undefined) {
    const id = await rule.add(ctx, unit.record);
    if (id === null) return;
    added.set(unit.record.key, id);
    ctx.counts.added++;
  } else if (await rule.change(ctx, idOf(unit.record.key), unit.record)) ctx.counts.changed++;
};

const versionedStore = (tx: Store): Store => ({
  ...tx,
  update: async (name, where, patch) => {
    const recordId = VERSIONED_TABLES.has(name) ? (where as { id?: unknown }).id : undefined;
    if (typeof recordId === "string") await tx.forceBumpVersion(recordId);
    await tx.update(name, where, patch);
  },
});

const preview = async <D extends Dataset>(s: Store, clock: Clock, work: Work<D>, importRunId: string, senseThreshold: number) => {
  const ctx = runContext(versionedStore(previewStore(s)), clock, work.dataset, importRunId, senseThreshold, {});
  const added = new Map<string, string>();
  for (const unit of work.units) await applyUnit(ctx, work, added, unit);
  await ctx.settleSuspensions();
  return { counts: ctx.counts, notes: ctx.notes };
};

const sum = (a: Partial<Counts>, b: Counts) => Object.fromEntries(COUNT_KEYS.map((k) => [k, (a[k] || 0) + b[k]])) as Counts;

type Job<D extends Dataset> = Work<D> & { importRunId: string; senseThreshold: number; stepRows: number; shared: Shared };

const stillPreparing = async <D extends Dataset>(ctx: RunCtx, { dataset, ids, stepRows }: Job<D>, unit: Unit<Records[D]>) => {
  const rule = RULES[dataset] as Rules<Records[D]>;
  if (!rule.prepare || "gone" in unit) return false;
  const id = ids.get(unit.record.key);
  return id !== undefined && rule.prepare(ctx, id, unit.record, stepRows);
};

const step = <D extends Dataset>(s: Store, clock: Clock, job: Job<D>) =>
  s.atomically(async (tx) => {
    const { importRunId, units, stepRows } = job;
    const [run] = await tx.rows("importRun", { id: importRunId });
    const [progress] = await tx.rows("importProgress", { importRunId });
    const meter = metered(tx, stepRows);
    const ctx = runContext(versionedStore(meter.store), clock, job.dataset, importRunId, job.senseThreshold, job.shared);
    const added = new Map<string, string>();
    let done = progress!.done;
    while (done < units.length && !meter.full() && !(await stillPreparing(ctx, job, units[done]!))) {
      await applyUnit(ctx, job, added, units[done]!);
      done++;
    }
    await ctx.settleSuspensions();
    const counts = sum(run!.counts, ctx.counts);
    const notes = [...progress!.notes, ...ctx.notes];
    const finished = done === units.length;
    await tx.update("importRun", { id: importRunId }, finished ? { status: "applied", counts, appliedAt: clock.now() } : { counts });
    if (finished) await tx.remove("importProgress", { importRunId });
    else await tx.update("importProgress", { importRunId }, { done, notes });
    return { finished, counts, notes, added };
  });

const applySteps = async <D extends Dataset>(s: Store, clock: Clock, job: Job<D>) => {
  const ids = new Map(job.ids);
  for (;;) {
    const result = await step(s, clock, { ...job, ids });
    for (const [key, id] of result.added) ids.set(key, id);
    if (result.finished) return result;
  }
};

const start = (s: Store, dataset: Dataset, importRunId: string, info: Run) =>
  s.atomically(async (tx) => {
    for (const old of await tx.rows("importRun", { dataset, status: "applying" })) {
      await tx.update("importRun", { id: old.id }, { status: "superseded" });
      await tx.remove("importProgress", { importRunId: old.id });
    }
    await tx.insert("importRun", [{ id: importRunId, dataset, ...info, status: "applying", counts: {}, appliedAt: null }]);
    await tx.insert("importProgress", [{ importRunId, done: 0, notes: [] }]);
  });

const holdBack = async (s: Store, clock: Clock, dataset: Dataset, importRunId: string, info: Run, counts: Counts, reasons: string[]) =>
  s.atomically(async (tx) => {
    await tx.insert("importRun", [{ id: importRunId, dataset, ...info, status: "breaker tripped", counts, appliedAt: null }]);
    await rules(tx, clock).enqueue({ reason: "breaker tripped", importRunId, detail: { reasons, counts } });
  });

const requireWhole = async (s: Store, dataset: Dataset) => {
  const needed = DEPENDS_ON[dataset];
  if (needed && (await s.rows("importRun", { dataset: needed, status: "applying" })).length) {
    throw new Error(`${dataset} needs ${needed}, whose import was interrupted. Run the ${needed} import again first.`);
  }
};

export const applySnapshot = async <D extends Dataset>(
  s: Store,
  clock: Clock,
  dataset: D,
  info: Run,
  records: Records[D][],
  options: SnapshotOptions = {},
): Promise<SnapshotReport> => {
  const [done] = await s.rows("importRun", { dataset, upstreamVersion: info.upstreamVersion, status: "applied" });
  if (done) return { importRunId: done.id, status: "unchanged", counts: done.counts as Counts, tripped: [] };
  await requireWhole(s, dataset);
  const { senseThreshold = 0.5, stepRows = STEP_ROWS } = options;
  const work = await workOf(s, dataset, records);
  const [interrupted] = await s.rows("importRun", { dataset, ...info, status: "applying" });
  const importRunId = interrupted ? interrupted.id : clock.newId();
  if (!interrupted) {
    if (!options.release) {
      const { counts, notes } = await preview(s, clock, work, importRunId, senseThreshold);
      const reasons = tripped(counts, work.ids.size, options.breaker || DEFAULT_BREAKER);
      if (reasons.length) {
        await holdBack(s, clock, dataset, importRunId, info, counts, reasons);
        return { importRunId, status: "breaker tripped", counts, tripped: reasons, notes };
      }
    }
    await start(s, dataset, importRunId, info);
  }
  const { counts, notes } = await applySteps(s, clock, { ...work, importRunId, senseThreshold, stepRows, shared: {} });
  return { importRunId, status: "applied", counts, tripped: [], notes };
};
