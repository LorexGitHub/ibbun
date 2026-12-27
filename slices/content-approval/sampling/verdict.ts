import type { DecisionOutcome } from "@ibbun/content-graph/authoring";
import { StudyItemId } from "@ibbun/shared";
import type { Rec } from "../src/drafts.ts";
import { retry } from "../src/retry.ts";
import type { Context } from "./context.ts";
import { exceedsThreshold, latestVerdicts } from "./rules.ts";
import type { Sample, SampleKind } from "./types.ts";

const SUPERVISOR = { kind: "supervisor" } as const;

const studyItemOfExplanation = async (c: Context, id: string): Promise<StudyItemId | undefined> => {
  const [explanation] = await c.authoring.rows("japaneseExplanation", { id });
  const [sense] = explanation?.wordSenseId ? await c.authoring.rows("wordSense", { id: explanation.wordSenseId }) : [];
  const item = explanation?.grammarPointId ?? sense?.wordId;
  if (!item) return undefined;
  const studyItemId = StudyItemId.safeParse(item);
  if (!studyItemId.success) throw new Error(`japanese explanation ${id} names ${item}, which is no Study Item id`);
  return studyItemId.data;
};

const metThroughSentence = async (c: Context, sentenceId: string): Promise<boolean> => {
  const examples = await c.authoring.rows("example", { sentenceId });
  return (await Promise.all(examples.map((e) => c.progress.met({ exampleId: e.id })))).some(Boolean);
};

const metBy = async (c: Context, { table, id }: Rec): Promise<boolean> => {
  if (table === "example") return c.progress.met({ exampleId: id });
  if (table === "sentence") return metThroughSentence(c, id);
  const item = table === "japaneseExplanation" ? await studyItemOfExplanation(c, id) : undefined;
  return item ? c.progress.met({ studyItemId: item }) : false;
};

const expectedFor = (unit: Rec[], expectedVersions: ReadonlyMap<string, number>, { table, id }: Rec): number => {
  const version = expectedVersions.get(id);
  if (version === undefined) throw new TypeError(`missing expected version for ${table} ${id} (unit has ${unit.length} records)`);
  return version;
};

const decideUnit = async (c: Context, unit: Rec[], expectedVersions: ReadonlyMap<string, number>, outcome: DecisionOutcome, reason: string | null) => {
  await c.authoring.decideUnit(
    unit.map((rec) => ({
      recordTable: rec.table,
      recordId: rec.id,
      expectedVersion: expectedFor(unit, expectedVersions, rec),
      outcome,
      decider: SUPERVISOR,
      reason,
    })),
  );
};

const takeDown = async (c: Context, s: Sample, expectedVersions: ReadonlyMap<string, number>, reason: string | null) =>
  decideUnit(c, s.unit, expectedVersions, (await metBy(c, s.primary)) ? "retired" : "rejected", reason);

const rejectHeld = async (c: Context, s: Sample, expectedVersions: ReadonlyMap<string, number>, reason: string | null) => {
  await decideUnit(c, s.unit, expectedVersions, "rejected", reason);
  if (s.requestId) await retry(c, s.requestId, [reason ?? "the supervisor rejected the draft"]);
};

const act = (c: Context, s: Sample, verdict: "confirm" | "reject", note: string | null, expectedVersions: ReadonlyMap<string, number>) => {
  if (s.reason === "held") return verdict === "confirm" ? decideUnit(c, s.unit, expectedVersions, "approved", note) : rejectHeld(c, s, expectedVersions, note);
  return verdict === "reject" ? takeDown(c, s, expectedVersions, note) : undefined;
};

const pauseWhenFailing = async (c: Context, kind: SampleKind) => {
  const state = await c.store.state(kind);
  const verdicts = latestVerdicts(await c.store.list({ kind }), state, c.config.errorWindow);
  if (!state.paused && exceedsThreshold(verdicts, c.config)) await c.store.saveState({ ...state, paused: true });
};

export const verdict = async (
  c: Context,
  id: string,
  decision: "confirm" | "reject",
  note: string | null = null,
  expectedVersions: ReadonlyMap<string, number>,
) => {
  const s = await c.store.get(id);
  if (!s) throw new Error(`no sample ${id}`);
  if (s.status !== "pending") throw new Error(`sample ${id} was already settled`);
  await act(c, s, decision, note, expectedVersions);
  await c.store.settle(id, decision === "confirm" ? "confirmed" : "rejected", note, c.now());
  await pauseWhenFailing(c, s.kind);
};

export const resume = async (c: Context, kind: SampleKind) => {
  await c.store.saveState({ ...(await c.store.state(kind)), paused: false, resumedAt: c.now() });
};
