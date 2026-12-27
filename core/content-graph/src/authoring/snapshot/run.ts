import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { currentLevel as levelOf } from "../../levels/levels.ts";
import type { Licence } from "../../schema.ts";
import { rules, type Clock } from "../authoring.ts";
import type { QueueReason } from "../schema.ts";
import type { Row, Store } from "../store.ts";
import { COUNT_KEYS, type Counts, type Dataset } from "./types.ts";

export const same = isDeepStrictEqual;

const derivedId = (seed: string) => {
  const hex = createHash("sha256").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

export type Shared = Record<string, Promise<unknown>>;

export const loadOnce = <T>(shared: Shared, name: string, load: () => Promise<T>): Promise<T> => {
  if (!shared[name]) {
    shared[name] = load();
    shared[name].catch(() => delete shared[name]);
  }
  return shared[name] as Promise<T>;
};

const base = (tx: Store, clock: Clock, dataset: Dataset, importRunId: string, senseThreshold: number, shared: Shared) => {
  const r = rules(tx, clock, { importRunId });
  return {
    tx,
    clock,
    dataset,
    importRunId,
    senseThreshold,
    shared,
    r,
    counts: Object.fromEntries(COUNT_KEYS.map((k) => [k, 0])) as Counts,
    notes: [] as string[],
    enqueue: (reason: QueueReason, recordId: string, detail: unknown = null) => r.enqueue({ reason, recordId, detail }),
    sourceKey: (upstreamKey: string, recordId: string) => tx.insert("sourceKey", [{ dataset, upstreamKey, recordId }]),
  };
};
type Base = ReturnType<typeof base>;

const provenances = ({ tx, clock, importRunId }: Base) => {
  const insert = async (source: Row<"provenance">["source"], licence: Licence, author: string | null, sourceUrl: string | null, inputs: string[]) => {
    const id = clock.newId();
    await tx.insert("provenance", [{ id, source, licence, author, sourceUrl, inputs }]);
    return id;
  };
  return {
    provenance: (licence: Licence, author: string | null = null, sourceUrl: string | null = null) =>
      insert({ kind: "import", importRunId }, licence, author, sourceUrl, []),
    derivedProvenance: (licence: Licence, inputs: string[]) => insert({ kind: "derived", process: "refresh", version: "1" }, licence, null, null, inputs),
    runProvenance: async (name: string, licence: Licence, author: string, sourceUrl: string) => {
      const id = derivedId(`${importRunId}:${name}`);
      if (!(await tx.rows("provenance", { id })).length) {
        await tx.insert("provenance", [{ id, source: { kind: "import", importRunId }, licence, author, sourceUrl, inputs: [] }]);
      }
      return id;
    },
  };
};

const overrides = ({ tx, counts, enqueue }: Base) => ({
  checkOverrides: async (recordId: string, upstream: Record<string, unknown>) => {
    for (const o of await tx.rows("override", { recordId, state: "active" })) {
      if (same(o.basedOn, upstream[o.field])) continue;
      counts.staleOverrides++;
      await tx.update("override", { id: o.id }, { state: "stale" });
      await enqueue("stale override", recordId, { overrideId: o.id, field: o.field });
    }
  },

  orphanOverrides: async (recordId: string, successor: string | null = null) => {
    for (const o of await tx.rows("override", { recordId })) {
      if (o.state === "orphaned") continue;
      counts.orphanedOverrides++;
      await tx.update("override", { id: o.id }, { state: "orphaned" });
      await enqueue("orphaned override", recordId, { overrideId: o.id, suggestedTarget: successor });
    }
  },
});

const examples = ({ tx, counts, enqueue, r }: Base) => {
  const suspendedBefore = new Map<string, boolean>();
  const touch = async (studyItemId: string) => {
    if (!suspendedBefore.has(studyItemId)) suspendedBefore.set(studyItemId, await r.isSuspended(studyItemId));
  };
  return {
    touch,

    settleSuspensions: async () => {
      for (const [id, before] of suspendedBefore) {
        const [item] = await tx.rows("studyItem", { id });
        if (!item!.retired && (await r.checkSuspension(id)) && !before) counts.suspended++;
      }
    },

    redraft: async (example: Row<"example">, reason: QueueReason) => {
      await touch(example.studyItemId);
      if (example.approval === "approved") counts.approvedExamplesRedrafted++;
      counts.examplesRedrafted++;
      await tx.update("example", { id: example.id }, { approval: "draft" });
      await enqueue(reason, example.id);
    },
  };
};

const currentLevel = async (tx: Store, studyItemId: string) => levelOf(await tx.rows("levelCandidate", { studyItemId }));

const countLevelLoss = async (b: Base, id: string, successor: string | null) => {
  if (!(await currentLevel(b.tx, id))) return;
  b.counts.levelsChanged++;
  if (!successor) b.counts.retiredLevelledWithoutSuccessor++;
};

export const runContext = (tx: Store, clock: Clock, dataset: Dataset, importRunId: string, senseThreshold: number, shared: Shared) => {
  const b = base(tx, clock, dataset, importRunId, senseThreshold, shared);
  const o = overrides(b);
  return {
    ...b,
    ...provenances(b),
    ...o,
    ...examples(b),
    currentLevel: (studyItemId: string) => currentLevel(tx, studyItemId),

    retireWord: async (id: string, successor: string | null) => {
      b.counts.retired++;
      await countLevelLoss(b, id, successor);
      await tx.update("word", { id }, { retired: true });
      await o.orphanOverrides(id, successor);
    },
  };
};
export type RunCtx = ReturnType<typeof runContext>;
