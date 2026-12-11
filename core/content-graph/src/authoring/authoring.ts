import { randomUUID } from "node:crypto";
import type { Decider, DecisionOutcome, GenerationStatus, QueueReason, Verdict } from "./schema.ts";
import { parseLicence } from "../licensing.ts";
import { currentLevel } from "../levels/levels.ts";
import { checkMatcherRule, kanjiIn, type KanjiFacts } from "./checks/explanation.ts";
import type { MatcherRule } from "./checks/matcher.ts";
import { fail, type Failure } from "./checks/types.ts";
import type { Row, Store, TableName, Where } from "./store.ts";
import { applySnapshot } from "./snapshot/apply.ts";
import type { Dataset, Records, Run, SnapshotOptions, SnapshotReport } from "./snapshot/types.ts";

/** Tables whose rows are Content Graph records: an `id`, an approval state and a retired flag. */
export type RecordTable = {
  [N in TableName]: Row<N> extends { id: string; approval: unknown; retired: boolean } ? N : never;
}[TableName];

export type Decision = {
  recordTable: RecordTable;
  recordId: string;
  outcome: DecisionOutcome;
  decider: Decider;
  verdicts?: Verdict[];
  reason?: string | null;
};

/** The link tables a rebuild may replace: nothing points at their rows (ADR 0004). */
export const DERIVED_LINK_TABLES = ["wordContainsKanji", "sentenceUsesWord", "clipVoicesSentence", "wordSupersededBy"] as const;
export type DerivedLinkTable = (typeof DERIVED_LINK_TABLES)[number];

export type GenerationRequest = Row<"generationRequest">;
export type GenerationRun = Row<"generationRun">;
export type QueueEntry = Row<"queueEntry">;
export type ApprovalDecision = Row<"approvalDecision">;

export type QueueFilter = { reason?: QueueReason; importRunId?: string; generationRunId?: string };
export type NewQueueEntry = Pick<QueueEntry, "reason"> & Partial<Omit<QueueEntry, "id" | "reason" | "resolved" | "at">>;

export const MAX_ATTEMPTS = 3;
const LIVE: GenerationStatus[] = ["open", "in review"];

/** The `content-graph/authoring` interface: writes, approval, retirement, Generation Requests and the queue. */
export type Authoring = {
  /** Reads every row of a table that matches, drafts, rejected and retired included. */
  rows<N extends TableName>(name: N, where?: Where<N>): Promise<Row<N>[]>;
  insert<N extends TableName>(name: N, rows: Row<N>[]): Promise<void>;
  update<N extends TableName>(name: N, where: Where<N>, patch: Partial<Row<N>>): Promise<void>;

  /** Appends an Approval Decision and moves the record to it. Retiring or rejecting an Example may Suspend its Study Item. */
  decide(decision: Decision): Promise<ApprovalDecision>;
  decisions(recordId: string): Promise<ApprovalDecision[]>;
  /** The outcome of the record's latest decision, or null if none was made. */
  approvalState(recordId: string): Promise<DecisionOutcome | null>;

  /** What the Japanese Explanation check knows of each Kanji in `text` that has a Kanji record: its current level and whether it is jōyō. */
  kanjiFacts(text: string): Promise<Map<string, KanjiFacts>>;

  /** Suspended: the Study Item has no approved, non-retired Example, or it is a Grammar Point with no approved, non-retired Japanese Explanation. */
  isSuspended(studyItemId: string): Promise<boolean>;
  /** Queues `suspended` when the Study Item is Suspended, and a Generation Request for Examples when it has none. Returns whether it is. */
  checkSuspension(studyItemId: string): Promise<boolean>;

  /** Runs `rule` against the Grammar Point's approved demonstrates-link Sentences and approved Examples; fails when it has none (ADR 0022). */
  checkMatcherRule(grammarPointId: string, rule: MatcherRule): Promise<Failure[]>;

  /** Opens a Generation Request, or returns the one already open for (target, kind). */
  requestGeneration(request: { targetId: string; kind: string; reason: string }): Promise<GenerationRequest>;
  setGenerationStatus(id: string, status: "in review" | "done"): Promise<void>;
  /** Atomically moves an `open` request to `in review` before its Claude call. False if another run already claimed it. */
  claimGeneration(id: string): Promise<boolean>;
  /** Gives a claimed request back to `open`, for a run that failed before it could use an attempt. */
  releaseGeneration(id: string): Promise<void>;
  /** Uses one attempt; after the last, the request fails and goes to the queue as `generation failed`. */
  failAttempt(id: string): Promise<GenerationRequest>;
  recordGenerationRun(run: Omit<GenerationRun, "id" | "at">): Promise<GenerationRun>;

  enqueue(entry: NewQueueEntry): Promise<QueueEntry>;
  /** Unresolved queue entries, oldest first. */
  queue(filter?: QueueFilter): Promise<QueueEntry[]>;
  resolve(entryId: string): Promise<void>;

  /** Hard-deletes derived links by id, the one exception to "nothing is hard-deleted". Rejects a link whose Provenance is not `derived`. */
  removeDerivedLinks(name: DerivedLinkTable, ids: string[]): Promise<void>;

  /** Applies one dataset's normalised snapshot in one transaction under the refresh rules (import-pipeline.md). */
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

/** The rules that run inside a caller's transaction; `tag` lands on every queue entry they write. */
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

  const lacksExplanation = async (studyItemId: string) =>
    (await s.rows("grammarPoint", { studyItemId })).length > 0 &&
    !(await s.rows("japaneseExplanation", { grammarPointId: studyItemId, approval: "approved", retired: false })).length;

  const isSuspended = async (studyItemId: string) => !(await hasExample(studyItemId)) || (await lacksExplanation(studyItemId));

  const checkSuspension = async (studyItemId: string) => {
    const example = await hasExample(studyItemId);
    if (example && !(await lacksExplanation(studyItemId))) return false;
    const queued = await s.rows("queueEntry", { reason: "suspended", recordId: studyItemId, resolved: false });
    if (!queued.length) await enqueue({ reason: "suspended", recordId: studyItemId });
    if (!example) await requestGeneration({ targetId: studyItemId, kind: "examples", reason: "suspended" });
    return true;
  };

  return { enqueue, requestGeneration, isSuspended, checkSuspension };
};

/** What a decision on an Example sets off: a top-up when one is retired, and Suspension when none is left. */
const afterExampleDecision = async (tx: Store, clock: Clock, exampleId: string, outcome: DecisionOutcome) => {
  const [example] = await tx.rows("example", { id: exampleId });
  if (!example || outcome === "approved") return;
  const r = rules(tx, clock);
  if (outcome === "retired") await r.requestGeneration({ targetId: example.studyItemId, kind: "examples", reason: "example retired" });
  await r.checkSuspension(example.studyItemId);
};

/** Rejecting or retiring a Grammar Point's Japanese Explanation may Suspend the point. */
const afterExplanationDecision = async (tx: Store, clock: Clock, explanationId: string, outcome: DecisionOutcome) => {
  const [explanation] = await tx.rows("japaneseExplanation", { id: explanationId });
  if (!explanation?.grammarPointId || outcome === "approved") return;
  await rules(tx, clock).checkSuspension(explanation.grammarPointId);
};

const decide = async (tx: Store, clock: Clock, { verdicts = [], reason = null, ...decision }: Decision): Promise<ApprovalDecision> => {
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
  if (decision.recordTable === "japaneseExplanation") await afterExplanationDecision(tx, clock, decision.recordId, decision.outcome);
  return row;
};

const failAttempt = async (tx: Store, clock: Clock, id: string): Promise<GenerationRequest> => {
  const [request] = await tx.rows("generationRequest", { id });
  if (!request) throw new Error(`no Generation Request ${id}`);
  const attempts = request.attempts + 1;
  const status: GenerationStatus = attempts >= MAX_ATTEMPTS ? "failed" : "open";
  await tx.update("generationRequest", { id }, { attempts, status });
  if (status === "failed") await rules(tx, clock).enqueue({ reason: "generation failed", generationRequestId: id, recordId: request.targetId });
  return { ...request, attempts, status };
};

/** KANJIDIC2 grades 1–6 and 8 are the jōyō Kanji, 9 and 10 jinmeiyō; other Kanji have no grade (docs/jlpt-levels.md). */
const isJoyo = (grade: number | null) => grade !== null && grade >= 1 && grade <= 8;

const kanjiFacts = async (s: Store, text: string): Promise<Map<string, KanjiFacts>> => {
  const facts = new Map<string, KanjiFacts>();
  for (const literal of kanjiIn(text)) {
    const [row] = await s.rows("kanji", { literal });
    if (row) facts.set(literal, { level: currentLevel(await s.rows("levelCandidate", { studyItemId: row.studyItemId })), joyo: isJoyo(row.grade) });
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

export const authoring = (s: Store, clock: Clock = systemClock): Authoring => {
  const { enqueue, isSuspended } = rules(s, clock);
  const decisions: Authoring["decisions"] = async (recordId) => byTime(await s.rows("approvalDecision", { recordId }));

  return {
    rows: (name, where) => s.rows(name, where),
    insert: async (name, rows) => {
      if (name === "provenance") for (const row of rows) parseLicence((row as Row<"provenance">).licence);
      await s.insert(name, rows);
    },
    update: async (name, where, patch) => {
      if (name === "provenance" && "licence" in patch) parseLicence(patch.licence);
      await s.update(name, where, patch);
    },

    decide: (decision) => s.atomically((tx) => decide(tx, clock, decision)),
    decisions,
    approvalState: async (recordId) => {
      const latest = (await decisions(recordId)).at(-1);
      return latest ? latest.outcome : null;
    },

    kanjiFacts: (text) => kanjiFacts(s, text),

    isSuspended,
    checkSuspension: (studyItemId) => s.atomically((tx) => rules(tx, clock).checkSuspension(studyItemId)),

    checkMatcherRule: (grammarPointId, rule) => checkPointMatcherRule(s, grammarPointId, rule),

    requestGeneration: (request) => s.atomically((tx) => rules(tx, clock).requestGeneration(request)),
    setGenerationStatus: (id, status) => s.update("generationRequest", { id }, { status }),
    claimGeneration: (id) => s.claim("generationRequest", { id, status: "open" }, { status: "in review" }),
    releaseGeneration: (id) => s.update("generationRequest", { id, status: "in review" }, { status: "open" }),
    failAttempt: (id) => s.atomically((tx) => failAttempt(tx, clock, id)),
    recordGenerationRun: async (run) => {
      const row: GenerationRun = { id: clock.newId(), ...run, at: clock.now() };
      await s.insert("generationRun", [row]);
      return row;
    },

    enqueue,
    queue: async (filter = {}) => byTime(await s.rows("queueEntry", { ...filter, resolved: false })),
    resolve: (id) => s.update("queueEntry", { id }, { resolved: true }),

    removeDerivedLinks: (name, ids) => s.atomically((tx) => removeDerivedLinks(tx, name, ids)),

    applySnapshot: (dataset, run, records, options) => applySnapshot(s, clock, dataset, run, records, options),
  };
};
