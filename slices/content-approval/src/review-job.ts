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
import { checkBatchText, type BatchTextCheck } from "../rubrics/reading-passage/index.ts";
import { retry } from "./retry.ts";
import { escalateWords, outOfReachWords, wordsWithWrongLevel } from "./word-levels.ts";
import type { Sampling } from "../sampling/sampler.ts";
import { review, type Judgement, type Review } from "./reviewer.ts";

export type ReviewDeps = { authoring: Authoring; nlp: Nlp; llm: Llm; jobs: Jobs; config: ApprovalConfig; sampling: Sampling; progress: Progress; texts: Texts };

const CHECKS: Decider = { kind: "derived", process: "content-approval/automatic-checks", version: "1" };

type Result = Judgement | { outcome: "held" };

const decideUnit = async (a: Authoring, draft: Draft, outcome: DecisionOutcome, decider: Decider, reason?: string, verdicts: Review["verdicts"] = []) => {
  const levels = outcome === "approved" && draft.kind === "grammar-fields" ? draft.levels : [];
  const records = outcome === "escalated" ? [draft.primary] : [...levels, ...draft.records];
  for (const { table, id } of records) await a.decide({ recordTable: table, recordId: id, outcome, decider, reason, verdicts });
};

const automatic = (a: Authoring, d: ReviewDeps, draft: Draft): Promise<ExampleCheck | ExplanationCheck | GrammarFieldsCheck | BatchTextCheck | PracticeTextCheck> => {
  if (draft.kind === "example") return checkExample(a, d.nlp, d.config, draft);
  if (draft.kind === "reading-passage") return checkBatchText(a, d.nlp, d.progress, draft);
  if (draft.kind === "practice-text") return checkPracticeText(a, d.nlp, d.progress, draft);
  return draft.kind === "grammar-fields" ? checkGrammarFields(a, draft) : checkExplanation(a, draft);
};

const approve = async (d: ReviewDeps, draft: Draft, requestId: string, decider: Extract<Decider, { kind: "reviewer" }>, verdicts: Review["verdicts"]): Promise<Result> => {
  const { model, rubricVersion } = decider;
  const gate = await d.sampling.admit({ kind: draft.kind, model, rubricVersion, primary: draft.primary, unit: draft.records, requestId });
  if (gate === "hold") return { outcome: "held" };
  await decideUnit(d.authoring, draft, "approved", decider, undefined, verdicts);
  return { outcome: "approved" };
};

const escalateWordLevels = async (d: ReviewDeps, draft: Draft, check: PracticeTextCheck | BatchTextCheck): Promise<Judgement | undefined> => {
  if (draft.kind !== "reading-passage" && draft.kind !== "practice-text") return undefined;
  const words = outOfReachWords(check.sentences, check.failures);
  const level = draft.kind === "reading-passage" ? (draft.level ?? "Unlevelled") : draft.record.level;
  const found = words && (await wordsWithWrongLevel(d.llm, d.config.minConfidence, level, words, check.sentences));
  if (!found) return undefined;
  await escalateWords(d.authoring, draft.primary.id, level, found);
  const reason = `${found.words.map((w) => `${w.surface} (${w.level})`).join("、")}: the JLPT Level looks wrong`;
  await decideUnit(d.authoring, draft, "escalated", { kind: "reviewer", model: found.model, rubricVersion: found.rubricVersion }, reason);
  return { outcome: "escalated", reason };
};

const decideDraft = async (d: ReviewDeps, draft: Draft, requestId: string): Promise<Result> => {
  const a = d.authoring;
  const check = await automatic(a, d, draft);
  if (draft.kind === "example") await a.update("sentence", { id: draft.sentence.id }, { tokens: (check as ExampleCheck).tokens });
  if (check.failures.length) {
    const escalated = await escalateWordLevels(d, draft, check as PracticeTextCheck | BatchTextCheck);
    if (escalated) return escalated;
    const reason = check.failures.map((f) => `${f.check}: ${f.message}`).join("\n");
    await decideUnit(a, draft, "rejected", CHECKS, reason);
    return { outcome: "rejected", reason };
  }
  const { judgement, verdicts, model, rubric } = await review(d.llm, d.config.minConfidence, draft, check);
  const decider = { kind: "reviewer" as const, model, rubricVersion: rubric.version };
  if (judgement.outcome === "approved") return approve(d, draft, requestId, decider, verdicts);
  await decideUnit(a, draft, judgement.outcome, decider, "reason" in judgement ? judgement.reason : undefined, verdicts);
  return judgement;
};

const draftsToReview = async (a: Authoring, texts: Texts, request: GenerationRequest, runId: string): Promise<Draft[]> => {
  if (request.status === "done" || request.status === "failed") return [];
  const drafts = await draftsOfRun(a, texts, request.kind, runId);
  if (!drafts.length && request.status === "open") throw new Error(`Generation Run ${runId} wrote no draft to review`);
  return drafts;
};

const settle = async (d: ReviewDeps, requestId: string, results: Result[]) => {
  const rejected = results.flatMap((r) => (r.outcome === "rejected" ? [r.reason] : []));
  if (rejected.length) return retry(d, requestId, rejected);
  if (results.every((r) => r.outcome === "approved")) await d.authoring.setGenerationStatus(requestId, "done");
};

export const reviewRun = async (d: ReviewDeps, { requestId, runId }: { requestId: string; runId: string }) => {
  const [request] = await d.authoring.rows("generationRequest", { id: requestId });
  if (!request) throw new Error(`no Generation Request ${requestId}`);
  const drafts = await draftsToReview(d.authoring, d.texts, request, runId);
  if (!drafts.length) return;
  await d.authoring.setGenerationStatus(requestId, "in review");
  const results: Result[] = [];
  for (const draft of drafts) results.push(await decideDraft(d, draft, requestId));
  await settle(d, requestId, results);
};
