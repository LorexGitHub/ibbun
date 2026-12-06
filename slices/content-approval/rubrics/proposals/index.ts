import { randomUUID } from "node:crypto";
import type { Authoring, Decider, QueueEntry } from "@ibbun/content-graph/authoring";
import type { Llm } from "@ibbun/llm";
import { z } from "zod";
import type { ApprovalConfig } from "../../src/config.ts";
import { judge, ReviewerAnswer, type Judgement } from "../../src/reviewer.ts";
import { fill, rubricFor } from "../../src/rubrics.ts";

export type MergeDeps = { authoring: Authoring; llm: Llm; config: ApprovalConfig };

/** What content-generation attaches to a `merge proposal`: the hanabira point and the Tanos entry it matches, or none. */
const MergeDetail = z.object({ hanabiraId: z.string(), tanosId: z.string().nullable(), confidence: z.string(), reason: z.string() });
type MergeDetail = z.output<typeof MergeDetail>;

const PROCESS = "content-approval/merge";
const VERSION = "1";

/** A Grammar Point as the reviewer reads it: title, forms, meaning and levels. */
const describePoint = async (a: Authoring, studyItemId: string): Promise<string> => {
  const [point] = await a.rows("grammarPoint", { studyItemId });
  if (!point) throw new Error(`merge proposal names ${studyItemId}, which is no Grammar Point`);
  const levels = (await a.rows("levelCandidate", { studyItemId, retired: false })).map((l) => l.level);
  return `${point.title} (forms: ${point.forms.map((f) => f.text).join("、")}) — ${point.meaning}${levels.length ? ` [${levels.join(", ")}]` : ""}`;
};

const detailOf = (entry: QueueEntry): MergeDetail => {
  const parsed = MergeDetail.safeParse(entry.detail);
  if (!parsed.success) throw new Error(`merge proposal ${entry.id} names no hanabira point and Tanos entry`);
  return parsed.data;
};

/**
 * Approving a merge keeps the hanabira point, adds the Tanos level to it as a List Level Candidate whose Provenance
 * has the Tanos list as its input, and Retires the Tanos point (docs/content-approval.md#grammar-points-level-by-level).
 * Running it again changes nothing more.
 */
const applyMerge = async (a: Authoring, { hanabiraId, tanosId }: MergeDetail & { tanosId: string }, decider: Decider, verdicts: { criterion: string; pass: boolean; note: string }[]) => {
  const have = new Set((await a.rows("levelCandidate", { studyItemId: hanabiraId, retired: false })).map((l) => l.level));
  for (const candidate of (await a.rows("levelCandidate", { studyItemId: tanosId, kind: "list", retired: false })).filter((l) => !have.has(l.level))) {
    const provenanceId = randomUUID();
    await a.insert("provenance", [{ id: provenanceId, source: { kind: "derived", process: PROCESS, version: VERSION }, licence: "ibbun", author: null, sourceUrl: null, inputs: [candidate.provenanceId] }]);
    await a.insert("levelCandidate", [{ id: randomUUID(), studyItemId: hanabiraId, level: candidate.level, kind: "list", approval: "approved", retired: false, provenanceId }]);
    have.add(candidate.level);
  }
  const [tanos] = await a.rows("studyItem", { id: tanosId });
  if (!tanos?.retired) await a.decide({ recordTable: "studyItem", recordId: tanosId, outcome: "retired", decider, verdicts });
};

/** Reviews one merge proposal against the proposals rubric and acts on the verdict. */
const reviewMerge = async (d: MergeDeps, entry: QueueEntry): Promise<Judgement> => {
  const a = d.authoring;
  const detail = detailOf(entry);
  const rubric = rubricFor("proposals");
  const result = await d.llm.review({
    system: `Judge the proposal against every criterion. Rubric ${rubric.version}.`,
    prompt: fill(rubric.template, {
      proposalType: "merge",
      confidence: detail.confidence,
      reason: detail.reason,
      proposed: detail.tanosId === null ? `no match for: ${await describePoint(a, detail.hanabiraId)}` : `${await describePoint(a, detail.hanabiraId)}\nmatches Tanos entry: ${await describePoint(a, detail.tanosId)}`,
      candidates: "none recorded: the proposal names its pick only",
    }),
    output: ReviewerAnswer,
  });
  const judgement = judge(rubric.criteria, result.output, d.config.minConfidence);
  const verdicts = result.output.verdicts.map((v) => ({ criterion: v.criterion, pass: v.pass, note: v.note }));
  const decider: Decider = { kind: "reviewer", model: result.model, rubricVersion: rubric.version };
  if (judgement.outcome === "approved" && detail.tanosId !== null) await applyMerge(a, { ...detail, tanosId: detail.tanosId }, decider, verdicts);
  if (judgement.outcome === "escalated") await a.enqueue({ reason: "escalated", recordId: entry.recordId, detail: { from: entry.reason, reason: judgement.reason } });
  await a.resolve(entry.id);
  return judgement;
};

/** Reviews every open `merge proposal`. A proposal is resolved once decided, so running again only meets what is still open. */
export const reviewMergeProposals = async (d: MergeDeps): Promise<Judgement[]> => {
  const outcomes: Judgement[] = [];
  for (const entry of await d.authoring.queue({ reason: "merge proposal" })) outcomes.push(await reviewMerge(d, entry));
  return outcomes;
};
