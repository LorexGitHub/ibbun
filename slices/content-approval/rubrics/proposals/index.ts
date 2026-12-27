import { randomUUID } from "node:crypto";
import type { Authoring, Decider, QueueEntry } from "@ibbun/content-graph/authoring";
import type { Llm } from "@ibbun/llm";
import { z } from "zod";
import type { ApprovalConfig } from "../../src/config.ts";
import { askReviewer, judge, type Judgement } from "../../src/reviewer.ts";
import { fill, rubricFor } from "../../src/rubrics.ts";
import { entryDetail } from "../../src/entry-detail.ts";

export type MergeDeps = { authoring: Authoring; llm: Llm; config: ApprovalConfig };

const MergeDetail = z.strictObject({ hanabiraId: z.uuid(), tanosId: z.uuid().nullable(), confidence: z.enum(["high", "medium", "low"]), reason: z.string().min(1).max(2000) });
type MergeDetail = z.output<typeof MergeDetail>;

const PROCESS = "content-approval/merge";
const VERSION = "1";

const describePoint = async (a: Authoring, studyItemId: string): Promise<string> => {
  const [point] = await a.rows("grammarPoint", { studyItemId });
  if (!point) throw new Error(`merge proposal names ${studyItemId}, which is no Grammar Point`);
  const levels = (await a.rows("levelCandidate", { studyItemId, retired: false })).map((l) => l.level);
  return `${point.title} (forms: ${point.forms.map((f) => f.text).join("、")}) — ${point.meaning}${levels.length ? ` [${levels.join(", ")}]` : ""}`;
};

const detailOf = (entry: QueueEntry): MergeDetail => entryDetail(MergeDetail, entry, `merge proposal ${entry.id} names no hanabira point and Tanos entry`);

const applyMerge = async (a: Authoring, { hanabiraId, tanosId }: MergeDetail & { tanosId: string }, decider: Decider, verdicts: { criterion: string; pass: boolean; note: string }[], tanosVersion: number) => {
  const [tanos] = await a.rows("studyItem", { id: tanosId });
  if (!tanos?.retired) await a.decide({ recordTable: "studyItem", recordId: tanosId, expectedVersion: tanosVersion, outcome: "retired", decider, verdicts });
  const have = new Set((await a.rows("levelCandidate", { studyItemId: hanabiraId, retired: false })).map((l) => l.level));
  for (const candidate of (await a.rows("levelCandidate", { studyItemId: tanosId, kind: "list", retired: false })).filter((l) => !have.has(l.level))) {
    const provenanceId = randomUUID();
    await a.insert("provenance", [{ id: provenanceId, source: { kind: "derived", process: PROCESS, version: VERSION }, licence: "ibbun", author: null, sourceUrl: null, inputs: [candidate.provenanceId] }]);
    await a.insert("levelCandidate", [{ id: randomUUID(), studyItemId: hanabiraId, level: candidate.level, kind: "list", approval: "approved", retired: false, provenanceId }]);
    have.add(candidate.level);
  }
};

const reviewMerge = async (d: MergeDeps, entry: QueueEntry): Promise<Judgement> => {
  const a = d.authoring;
  const detail = detailOf(entry);
  const rubric = rubricFor("proposals");
  const tanosVersion = detail.tanosId === null ? 1 : await a.version(detail.tanosId);
  const asked = await askReviewer(
    d.llm,
    `Judge the proposal against every criterion. Rubric ${rubric.version}.`,
    fill(rubric.template, {
      proposalType: "merge",
      confidence: detail.confidence,
      reason: detail.reason,
      proposed: detail.tanosId === null ? `no match for: ${await describePoint(a, detail.hanabiraId)}` : `${await describePoint(a, detail.hanabiraId)}\nmatches Tanos entry: ${await describePoint(a, detail.tanosId)}`,
      candidates: "none recorded: the proposal names its pick only",
    }),
  );
  if ("unusable" in asked) {
    await a.enqueue({ reason: "escalated", recordId: entry.recordId, detail: { from: entry.reason, reason: asked.unusable } });
    await a.resolve(entry.id);
    return { outcome: "escalated", reason: asked.unusable };
  }
  const judgement = judge(rubric.criteria, asked.answer, d.config.minConfidence);
  const verdicts = asked.answer.verdicts.map((v) => ({ criterion: v.criterion, pass: v.pass, note: v.note }));
  const decider: Decider = { kind: "reviewer", model: asked.model, rubricVersion: rubric.version };
  if (judgement.outcome === "approved" && detail.tanosId !== null) await applyMerge(a, { ...detail, tanosId: detail.tanosId }, decider, verdicts, tanosVersion);
  if (judgement.outcome === "escalated") await a.enqueue({ reason: "escalated", recordId: entry.recordId, detail: { from: entry.reason, reason: judgement.reason } });
  await a.resolve(entry.id);
  return judgement;
};

export const reviewMergeProposals = async (d: MergeDeps): Promise<Judgement[]> => {
  const outcomes: Judgement[] = [];
  for (const entry of await d.authoring.queue({ reason: "merge proposal" })) outcomes.push(await reviewMerge(d, entry));
  return outcomes;
};
