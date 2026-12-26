import type { Authoring, Decider, DecisionOutcome, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { Jobs } from "@ibbun/jobs";
import type { Llm } from "@ibbun/llm";
import type { Nlp } from "@ibbun/nlp";
import type { Progress, Texts } from "@ibbun/progress";
import { checkExample, checkExplanation, type ExampleCheck, type ExplanationCheck } from "./checks.ts";
import type { ApprovalConfig } from "./config.ts";
import { draftsOfRun, type Draft } from "./drafts.ts";
import { checkGrammarFields, type GrammarFieldsCheck } from "../rubrics/grammar-fields/index.ts";
import { checkPracticeText, type PracticeTextCheck } from "../rubrics/practice-text/index.ts";
import { reviewBatchText, type BatchTextDraft } from "../rubrics/batch-text/index.ts";
import { retry } from "./retry.ts";
import { escalateWords, outOfReachWords, wordsWithWrongLevel } from "./word-levels.ts";
import type { Sampling } from "../sampling/sampler.ts";
import { review, type Judgement, type Review } from "./reviewer.ts";

export type ReviewDeps = { authoring: Authoring; nlp: Nlp; llm: Llm; jobs: Jobs; config: ApprovalConfig; sampling: Sampling; progress: Progress; texts: Texts };

const CHECKS: Decider = { kind: "derived", process: "content-approval/automatic-checks", version: "1" };

type Result = Judgement | { outcome: "held" };

type Reviewable = Exclude<Draft, BatchTextDraft>;

const decideUnit = async (
  a: Authoring,
  draft: Reviewable,
  versions: Map<string, number>,
  outcome: DecisionOutcome,
  decider: Decider,
  reason?: string,
  verdicts: Review["verdicts"] = [],
) => {
  const levels = outcome === "approved" && draft.kind === "grammar-fields" ? draft.levels : [];
  const records = outcome === "escalated" ? [draft.primary] : [...levels, ...draft.records];
  await a.decideUnit(records.map(({ table, id }) => ({ recordTable: table, recordId: id, expectedVersion: versions.get(id)!, outcome, decider, reason, verdicts })));
  for (const { id } of records) versions.set(id, versions.get(id)! + 1);
};

const automatic = (
  a: Authoring,
  d: ReviewDeps,
  draft: Reviewable,
  versions: Map<string, number>,
): Promise<ExampleCheck | ExplanationCheck | GrammarFieldsCheck | PracticeTextCheck> => {
  if (draft.kind === "example") return checkExample(a, d.nlp, d.config, draft);
  if (draft.kind === "practice-text") return checkPracticeText(a, d.nlp, d.progress, draft, versions);
  return draft.kind === "grammar-fields" ? checkGrammarFields(a, draft) : checkExplanation(a, draft);
};

const approve = async (
  d: ReviewDeps,
  draft: Reviewable,
  versions: Map<string, number>,
  requestId: string,
  decider: Extract<Decider, { kind: "reviewer" }>,
  verdicts: Review["verdicts"],
): Promise<Result> => {
  const { model, rubricVersion } = decider;
  const gate = await d.sampling.admit({ kind: draft.kind, model, rubricVersion, primary: draft.primary, unit: draft.records, requestId });
  if (gate === "hold") return { outcome: "held" };
  await decideUnit(d.authoring, draft, versions, "approved", decider, undefined, verdicts);
  return { outcome: "approved" };
};

const escalateWordLevels = async (d: ReviewDeps, draft: Reviewable, versions: Map<string, number>, check: PracticeTextCheck): Promise<Judgement | undefined> => {
  if (draft.kind !== "practice-text") return undefined;
  const words = outOfReachWords(check.sentences, check.failures);
  const found = words && (await wordsWithWrongLevel(d.llm, d.config.minConfidence, draft.record.level, words, check.sentences));
  if (!found) return undefined;
  await escalateWords(d.authoring, draft.primary.id, draft.record.level, found);
  const reason = `${found.words.map((w) => `${w.surface} (${w.level})`).join("、")}: the JLPT Level looks wrong`;
  await decideUnit(d.authoring, draft, versions, "escalated", { kind: "reviewer", model: found.model, rubricVersion: found.rubricVersion }, reason);
  return { outcome: "escalated", reason };
};

const decideDraft = async (d: ReviewDeps, draft: Reviewable, versions: Map<string, number>, requestId: string): Promise<Result> => {
  const a = d.authoring;
  const check = await automatic(a, d, draft, versions);
  if (draft.kind === "example") {
    const version = versions.get(draft.sentence.id)!;
    await a.update("sentence", { id: draft.sentence.id }, { tokens: (check as ExampleCheck).tokens }, version);
    versions.set(draft.sentence.id, version + 1);
  }
  if (check.failures.length) {
    const escalated = await escalateWordLevels(d, draft, versions, check as PracticeTextCheck);
    if (escalated) return escalated;
    const reason = check.failures.map((f) => `${f.check}: ${f.message}`).join("\n");
    await decideUnit(a, draft, versions, "rejected", CHECKS, reason);
    return { outcome: "rejected", reason };
  }
  const { judgement, verdicts, model, rubric } = await review(d.llm, d.config.minConfidence, draft, check);
  const decider = { kind: "reviewer" as const, model, rubricVersion: rubric.version };
  if (judgement.outcome === "approved") return approve(d, draft, versions, requestId, decider, verdicts);
  await decideUnit(a, draft, versions, judgement.outcome, decider, "reason" in judgement ? judgement.reason : undefined, verdicts);
  return judgement;
};

const draftsToReview = async (a: Authoring, texts: Texts, request: GenerationRequest, runId: string): Promise<Draft[]> => {
  if (request.status === "done" || request.status === "failed") return [];
  const drafts = await draftsOfRun(a, texts, request.kind, runId);
  if (!drafts.length && request.status === "open") throw new Error(`Generation Run ${runId} wrote no draft to review`);
  return drafts;
};

const recordIds = (draft: Draft): string[] => {
  if (draft.kind === "batch-text") return [...draft.lines.flatMap(({ link, sentence }) => [sentence.id, link.id]), draft.passage.id];
  return [...(draft.kind === "grammar-fields" ? draft.levels : []), ...draft.records].map((r) => r.id);
};

// why: content is read again after its versions, so a save between the two reads is refused, not overwritten
const draftsAtVersions = async ({ authoring, texts }: ReviewDeps, request: GenerationRequest, runId: string) => {
  const first = await draftsToReview(authoring, texts, request, runId);
  const versions = await authoring.versions(first.flatMap(recordIds));
  return { versions, drafts: first.length ? await draftsToReview(authoring, texts, request, runId) : first };
};

const settle = async (d: ReviewDeps, requestId: string, results: Result[]) => {
  const rejected = results.flatMap((r) => (r.outcome === "rejected" ? [r.reason] : []));
  if (rejected.length) return retry(d, requestId, rejected);
  if (results.every((r) => r.outcome === "approved")) await d.authoring.setGenerationStatus(requestId, "done");
};

export const reviewRun = async (d: ReviewDeps, { requestId, runId }: { requestId: string; runId: string }) => {
  const [request] = await d.authoring.rows("generationRequest", { id: requestId });
  if (!request) throw new Error(`no Generation Request ${requestId}`);
  const { versions, drafts } = await draftsAtVersions(d, request, runId);
  if (!drafts.length) return;
  await d.authoring.setGenerationStatus(requestId, "in review");
  const results: Result[] = [];
  for (const draft of drafts) {
    if (draft.kind === "batch-text") await reviewBatchText(d, draft, versions);
    else results.push(await decideDraft(d, draft, versions, requestId));
  }
  if (results.length) await settle(d, requestId, results);
};
