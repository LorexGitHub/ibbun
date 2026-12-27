import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Decider, DecisionOutcome, GenerationStatus, QueueReason, Verdict } from "./schema.ts";
import { parseLicence } from "../licensing.ts";
import { checkMatcherRule, kanjiIn, type KanjiFacts } from "./checks/explanation.ts";
import type { MatcherRule } from "./checks/matcher.ts";
import { fail, type Failure } from "./checks/types.ts";
import type { Row, Store, TableName, Where } from "./store.ts";
import * as input from "../input.ts";
import { applySnapshot } from "./snapshot/apply.ts";
import type { Dataset, Records, Run, SnapshotOptions, SnapshotReport } from "./snapshot/types.ts";

export type RecordTable = {
  [N in TableName]: Row<N> extends { id: string; approval: unknown; retired: boolean } ? N : never;
}[TableName];

export type Decision = {
  recordTable: RecordTable;
  recordId: string;
  expectedVersion: number;
  outcome: DecisionOutcome;
  decider: Decider;
  verdicts?: Verdict[];
  reason?: string | null;
};

export class StaleVersionError extends Error {
  readonly recordTable: string;
  readonly recordId: string;
  readonly expectedVersion: number;
  readonly currentVersion: number;
  constructor(recordTable: string, recordId: string, expectedVersion: number, currentVersion: number) {
    super(`${recordTable} ${recordId} changed since it was loaded (expected version ${expectedVersion}, now ${currentVersion}). Reload and try again.`);
    this.name = "StaleVersionError";
    this.recordTable = recordTable;
    this.recordId = recordId;
    this.expectedVersion = expectedVersion;
    this.currentVersion = currentVersion;
  }
}

export const DERIVED_LINK_TABLES = ["sentenceUsesWord", "wordSupersededBy"] as const;
export type DerivedLinkTable = (typeof DERIVED_LINK_TABLES)[number];

export type GenerationRequest = Row<"generationRequest">;
export type GenerationRun = Row<"generationRun">;
export type NewGenerationRun = Omit<GenerationRun, "id" | "at" | "inputTokens" | "outputTokens"> & Partial<Pick<GenerationRun, "inputTokens" | "outputTokens">>;
export type RequestRuns = { request: GenerationRequest; runs: GenerationRun[] };
export type QueueEntry = Row<"queueEntry">;
export type ApprovalDecision = Row<"approvalDecision">;

export type QueueFilter = { reason?: QueueReason; importRunId?: string; generationRunId?: string };
export type NewQueueEntry = Pick<QueueEntry, "reason"> & Partial<Omit<QueueEntry, "id" | "reason" | "resolved" | "at">>;

export const MAX_ATTEMPTS = 3;
const LIVE: GenerationStatus[] = ["open", "in review"];

export type Authoring = {
  rows<N extends TableName>(name: N, where?: Where<N>): Promise<Row<N>[]>;
  pick<N extends TableName, K extends keyof Row<N>>(name: N, columns: K[], where?: Where<N>): Promise<Pick<Row<N>, K>[]>;
  version(recordId: string): Promise<number>;
  versions(recordIds: readonly string[]): Promise<Map<string, number>>;
  insert<N extends TableName>(name: N, rows: Row<N>[]): Promise<void>;
  update<N extends TableName>(name: N, where: Where<N>, patch: Partial<Row<N>>, expectedVersion?: number): Promise<void>;

  decide(decision: Decision): Promise<ApprovalDecision>;
  decideUnit(decisions: Decision[]): Promise<ApprovalDecision[]>;
  decisions(recordId: string): Promise<ApprovalDecision[]>;
  approvalState(recordId: string): Promise<DecisionOutcome | null>;

  kanjiFacts(text: string): Promise<Map<string, KanjiFacts>>;

  isSuspended(studyItemId: string): Promise<boolean>;
  checkSuspension(studyItemId: string): Promise<boolean>;

  checkMatcherRule(grammarPointId: string, rule: MatcherRule): Promise<Failure[]>;

  requestGeneration(request: { targetId: string; kind: string; reason: string }): Promise<GenerationRequest>;
  setGenerationStatus(id: string, status: "in review" | "done"): Promise<void>;
  claimGeneration(id: string): Promise<boolean>;
  releaseGeneration(id: string): Promise<void>;
  failAttempt(id: string): Promise<GenerationRequest>;
  failGeneration(id: string): Promise<GenerationRequest>;
  recordGenerationRun(run: NewGenerationRun): Promise<GenerationRun>;
  generationRunsSince(kind: string, since: Date): Promise<RequestRuns[]>;

  enqueue(entry: NewQueueEntry): Promise<QueueEntry>;
  queue(filter?: QueueFilter): Promise<QueueEntry[]>;
  resolve(entryId: string): Promise<void>;

  removeDerivedLinks(name: DerivedLinkTable, ids: string[]): Promise<void>;

  applySnapshot<D extends Dataset>(dataset: D, run: Run, records: Records[D][], options?: SnapshotOptions): Promise<SnapshotReport>;
};

export type Clock = { now: () => Date; newId: () => string };
export const systemClock: Clock = { now: () => new Date(), newId: randomUUID };

const byTime = <T extends { at: Date }>(rows: T[]) => rows.sort((a, b) => a.at.getTime() - b.at.getTime());

const RECORD_PATCH: Record<DecisionOutcome, { approval?: "approved" | "rejected"; retired?: boolean }> = {
  approved: { approval: "approved" },
  rejected: { approval: "rejected" },
  escalated: {},
  retired: { retired: true },
};

export const rules = (s: Store, clock: Clock, tag: Partial<NewQueueEntry> = {}) => {
  const enqueue = async (entry: NewQueueEntry): Promise<QueueEntry> => {
    const row: QueueEntry = {
      id: clock.newId(),
      recordId: null,
      importRunId: null,
      generationRunId: null,
      generationRequestId: null,
      detail: null,
      ...tag,
      ...entry,
      resolved: false,
      at: clock.now(),
    };
    await s.insert("queueEntry", [row]);
    return row;
  };

  const requestGeneration = async ({ targetId, kind, reason }: { targetId: string; kind: string; reason: string }) => {
    const live = (await s.rows("generationRequest", { targetId, kind })).find((r) => LIVE.includes(r.status));
    if (live) return live;
    const row: GenerationRequest = { id: clock.newId(), targetId, kind, reason, attempts: 0, status: "open" };
    await s.insert("generationRequest", [row]);
    return row;
  };

  const hasExample = async (studyItemId: string) => (await s.rows("example", { studyItemId, approval: "approved", retired: false })).length > 0;

  const isSuspended = async (studyItemId: string) => !(await hasExample(studyItemId));

  const checkSuspension = async (studyItemId: string) => {
    if (await hasExample(studyItemId)) return false;
    const queued = await s.rows("queueEntry", { reason: "suspended", recordId: studyItemId, resolved: false });
    if (!queued.length) await enqueue({ reason: "suspended", recordId: studyItemId });
    await requestGeneration({ targetId: studyItemId, kind: "examples", reason: "suspended" });
    return true;
  };

  return { enqueue, requestGeneration, isSuspended, checkSuspension };
};

const afterExampleDecision = async (tx: Store, clock: Clock, exampleId: string, outcome: DecisionOutcome) => {
  const [example] = await tx.rows("example", { id: exampleId });
  if (!example || outcome === "approved") return;
  const r = rules(tx, clock);
  if (outcome === "retired") await r.requestGeneration({ targetId: example.studyItemId, kind: "examples", reason: "example retired" });
  await r.checkSuspension(example.studyItemId);
};

const ensureVersion = async (tx: Store, recordTable: string, recordId: string, expectedVersion: number) => {
  if (!(await tx.bumpVersion(recordId, expectedVersion))) {
    throw new StaleVersionError(recordTable, recordId, expectedVersion, await tx.version(recordId));
  }
};

const decide = async (tx: Store, clock: Clock, { verdicts = [], reason = null, expectedVersion, ...decision }: Decision): Promise<ApprovalDecision> => {
  await ensureVersion(tx, decision.recordTable, decision.recordId, expectedVersion);
  const row: ApprovalDecision = {
    id: clock.newId(),
    recordTable: decision.recordTable,
    recordId: decision.recordId,
    outcome: decision.outcome,
    decider: decision.decider,
    verdicts,
    reason,
    at: clock.now(),
  };
  await tx.insert("approvalDecision", [row]);
  const patch = RECORD_PATCH[decision.outcome];
  if (Object.keys(patch).length) await tx.update(decision.recordTable, { id: decision.recordId } as never, patch as never);
  if (decision.outcome === "escalated") await rules(tx, clock).enqueue({ reason: "escalated", recordId: decision.recordId });
  if (decision.recordTable === "example") await afterExampleDecision(tx, clock, decision.recordId, decision.outcome);
  return row;
};

const settleRequest = async (tx: Store, clock: Clock, id: string, attemptsAdded: number): Promise<GenerationRequest> => {
  const [request] = await tx.rows("generationRequest", { id });
  if (!request) throw new Error(`no Generation Request ${id}`);
  const attempts = request.attempts + attemptsAdded;
  const status: GenerationStatus = attemptsAdded === 0 || attempts >= MAX_ATTEMPTS ? "failed" : "open";
  await tx.update("generationRequest", { id }, { attempts, status });
  if (status === "failed") await rules(tx, clock).enqueue({ reason: "generation failed", generationRequestId: id, recordId: request.targetId });
  return { ...request, attempts, status };
};

const isJoyo = (grade: number | null) => grade !== null && grade >= 1 && grade <= 8;

const kanjiFacts = async (s: Store, text: string): Promise<Map<string, KanjiFacts>> => {
  const facts = new Map<string, KanjiFacts>();
  for (const literal of kanjiIn(text)) {
    const [row] = await s.rows("kanji", { literal });
    if (row) facts.set(literal, { level: row.level, joyo: isJoyo(row.grade) });
  }
  return facts;
};

const ownSentences = async (s: Store, grammarPointId: string) => {
  const links = await s.rows("sentenceDemonstratesGrammar", { grammarPointId, approval: "approved", retired: false });
  const examples = await s.rows("example", { studyItemId: grammarPointId, approval: "approved", retired: false });
  const ids = new Set([...links, ...examples].map((row) => row.sentenceId));
  return (await Promise.all([...ids].map((id) => s.rows("sentence", { id })))).flat();
};

const checkPointMatcherRule = async (s: Store, grammarPointId: string, rule: MatcherRule): Promise<Failure[]> => {
  const sentences = await ownSentences(s, grammarPointId);
  if (!sentences.length) return [fail("matcher-rule", "The Grammar Point has no approved Sentences to test the rule against.")];
  return checkMatcherRule(rule, sentences);
};

const removeDerivedLinks = async (s: Store, name: DerivedLinkTable, ids: string[]) => {
  if (!DERIVED_LINK_TABLES.includes(name)) throw new Error(`${name} is not a derived link table`);
  const wanted = new Set(ids);
  const links = (await s.rows(name)).filter((row) => wanted.has(row.id));
  const sources = new Map((await s.rows("provenance")).map((p) => [p.id, p.source.kind]));
  const kept = links.find((row) => sources.get(row.provenanceId) !== "derived");
  if (kept) throw new Error(`${name} ${kept.id} is not a derived link and cannot be deleted`);
  await s.removeByIds(name, links.map((row) => row.id));
};

const keyOf = (name: TableName, filter: object): string => {
  const column = name === "grammarPoint" ? "studyItemId" : "id";
  const value = (filter as Record<string, unknown>)[column];
  if (typeof value !== "string") throw new TypeError(`invalid ${name} filter: a versioned save must name ${column}`);
  return value;
};

export const authoring = (s: Store, clock: Clock = systemClock): Authoring => {
  const { enqueue, isSuspended } = rules(s, clock);
  const decisions: Authoring["decisions"] = async (recordId) => byTime(await s.rows("approvalDecision", { recordId }));
  const id = (value: unknown, what = "id") => input.parseInput(input.Uuid, value, what);
  const table = (value: unknown) => input.parseInput(input.TableName, value, "table name");
  const where = (name: TableName, value: unknown) => input.parseInput(input.whereSchema(name), value, `${name} filter`) as Where<typeof name>;

  return {
    rows: async (name, filter = {}) => s.rows(table(name) as typeof name, where(name, filter)),
    pick: async (name, columns, filter = {}) => {
      input.parseInput(input.columnsSchema(table(name)), columns, `${name} columns`);
      return s.pick(name, columns, where(name, filter));
    },
    version: async (recordId) => s.version(id(recordId, "record id")),
    versions: async (recordIds) => s.versions(input.parseInput(input.UuidList, recordIds, "record ids")),
    insert: async (name, rows) => {
      table(name);
      input.parseInput(z.array(input.rowSchema(name)).max(input.MAX_ROWS), rows, `${name} rows`);
      if (name === "provenance") for (const row of rows) parseLicence((row as Row<"provenance">).licence);
      await s.insert(name, rows);
    },
    update: async (name, filter, patch, expectedVersion) => {
      table(name);
      where(name, filter);
      input.parseInput(input.patchSchema(name), patch, `${name} patch`);
      if (name === "provenance" && "licence" in patch) parseLicence(patch.licence);
      if (!input.VERSIONED_TABLES.has(name)) return s.update(name, filter, patch);
      const recordId = keyOf(name, filter);
      const version = input.parseInput(input.Version, expectedVersion, "expected version");
      await s.atomically(async (tx) => {
        await ensureVersion(tx, name, recordId, version);
        await tx.update(name, filter, patch);
      });
    },

    decide: async (decision) => s.atomically((tx) => decide(tx, clock, input.parseInput(input.Decision, decision, "decision") as Decision)),
    decideUnit: async (batch) => {
      const parsed = input.parseInput(input.DecisionUnit, batch, "decision unit") as Decision[];
      return s.atomically(async (tx) => {
        const applied: ApprovalDecision[] = [];
        for (const decision of parsed) applied.push(await decide(tx, clock, decision));
        return applied;
      });
    },
    decisions: async (recordId) => decisions(id(recordId, "record id")),
    approvalState: async (recordId) => {
      const latest = (await decisions(id(recordId, "record id"))).at(-1);
      return latest ? latest.outcome : null;
    },

    kanjiFacts: async (text) => kanjiFacts(s, input.parseInput(input.KanjiText, text, "text")),

    isSuspended: async (studyItemId) => isSuspended(id(studyItemId, "study item id")),
    checkSuspension: async (studyItemId) => s.atomically((tx) => rules(tx, clock).checkSuspension(id(studyItemId, "study item id"))),

    checkMatcherRule: async (grammarPointId, rule) =>
      checkPointMatcherRule(s, id(grammarPointId, "grammar point id"), input.parseInput(input.MatcherRule, rule, "matcher rule") as MatcherRule),

    requestGeneration: async (request) => {
      const parsed = input.parseInput(input.GenerationRequestInput, request, "generation request");
      return s.atomically((tx) => rules(tx, clock).requestGeneration(parsed));
    },
    setGenerationStatus: async (requestId, status) =>
      s.update("generationRequest", { id: id(requestId, "generation request id") }, { status: input.parseInput(input.GenerationStatusInput, status, "status") }),
    claimGeneration: async (requestId) => s.claim("generationRequest", { id: id(requestId, "generation request id"), status: "open" }, { status: "in review" }),
    releaseGeneration: async (requestId) => s.update("generationRequest", { id: id(requestId, "generation request id"), status: "in review" }, { status: "open" }),
    failAttempt: async (requestId) => s.atomically((tx) => settleRequest(tx, clock, id(requestId, "generation request id"), 1)),
    failGeneration: async (requestId) => s.atomically((tx) => settleRequest(tx, clock, id(requestId, "generation request id"), 0)),
    recordGenerationRun: async (run) => {
      const row: GenerationRun = { id: clock.newId(), inputTokens: null, outputTokens: null, ...input.parseInput(input.GenerationRunInput, run, "generation run"), at: clock.now() };
      await s.insert("generationRun", [row]);
      return row;
    },
    generationRunsSince: async (kind, since) => {
      const [wanted, from] = input.parseInput(input.GenerationRunsSince, [kind, since], "generation runs filter");
      const requests = await s.rows("generationRequest", { kind: wanted });
      const runs = await s.rows("generationRun");
      return requests.flatMap((request) => {
        const own = byTime(runs.filter((run) => run.requestId === request.id));
        return own.some((run) => run.at >= from) ? [{ request, runs: own }] : [];
      });
    },

    enqueue: async (entry) => enqueue(input.parseInput(input.NewQueueEntry, entry, "queue entry") as NewQueueEntry),
    queue: async (filter = {}) => byTime(await s.rows("queueEntry", { ...input.parseInput(input.QueueFilter, filter, "queue filter"), resolved: false })),
    resolve: async (entryId) => s.update("queueEntry", { id: id(entryId, "queue entry id") }, { resolved: true }),

    removeDerivedLinks: async (name, ids) => {
      const link = input.parseInput(z.enum(DERIVED_LINK_TABLES), name, "link table");
      const wanted = input.parseInput(input.DerivedLinkIds, ids, "link ids");
      return s.atomically((tx) => removeDerivedLinks(tx, link, wanted));
    },

    applySnapshot: async (dataset, run, records, options = {}) => {
      const name = input.parseInput(input.Dataset, dataset, "dataset");
      input.parseInput(z.array(input.RECORDS[name]).max(input.MAX_RECORDS), records, `${name} records`);
      return applySnapshot(s, clock, dataset, input.parseInput(input.Run, run, "run"), records, input.parseInput(input.SnapshotOptions, options, "snapshot options"));
    },
  };
};
