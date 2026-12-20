import type { Authoring, Failure } from "@ibbun/content-graph/authoring";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import type { Jobs } from "@ibbun/jobs";
import type { Llm } from "@ibbun/llm";
import type { Nlp } from "@ibbun/nlp";
import { decideConfidence, type Confidence, type Progress, type Texts } from "@ibbun/progress";
import { retry } from "../../src/retry.ts";
import { checkBatchText } from "./checks.ts";
import type { BatchTextDraft } from "./draft.ts";
import { askForProblems, type Problem } from "./reviewer.ts";

export { batchTextDrafts, type BatchTextDraft } from "./draft.ts";

export type BatchReviewDeps = { authoring: Authoring; nlp: Nlp; llm: Llm; jobs: Jobs; progress: Progress; texts: Texts };

const FEEDBACK_MAX = 5000;

const feedbackOf = (problems: readonly Problem[]): string => {
  const lines = problems.map(({ sentence, why }) => `「${sentence}」: ${why}`);
  const fits = lines.reduce<string[]>((kept, line) => (kept.join("\n").length + line.length + 1 <= FEEDBACK_MAX ? [...kept, line] : kept), []);
  return fits.join("\n");
};

const show = async ({ authoring: a, texts }: BatchReviewDeps, draft: BatchTextDraft, confidence: Confidence) => {
  if (draft.record.confidence === null) await texts.setConfidence(draft.learnerId, draft.record.id, confidence);
  const approved = { approval: "approved" } as const;
  for (const { link, sentence } of draft.lines) {
    await a.update("sentence", { id: sentence.id }, approved);
    await a.update("passageContainsSentence", { id: link.id }, approved);
  }
  await a.update("readingPassage", { id: draft.passage.id }, approved);
  await a.setGenerationStatus(draft.requestId, "done");
};

const withoutText = ({ authoring }: BatchReviewDeps, { requestId }: BatchTextDraft) => authoring.failGeneration(requestId);

const firstPass = async (d: BatchReviewDeps, draft: BatchTextDraft, failures: Failure[]) => {
  if (failures.length) return retry(d, draft.requestId, failures.map((f) => `${f.check}: ${f.message}`));
  const problems = await askForProblems(d, draft);
  if (!problems) return withoutText(d, draft);
  if (!problems.length) return show(d, draft, decideConfidence({ reviewer: "clean" }));
  await d.jobs.enqueue(ContentGenerate, { requestId: draft.requestId, feedback: feedbackOf(problems), feedbackSource: "review" });
};

const afterFix = (d: BatchReviewDeps, draft: BatchTextDraft, failures: Failure[]) =>
  failures.some((f) => f.check === "batch-item")
    ? withoutText(d, draft)
    : show(d, draft, decideConfidence({ reviewer: "flagged", fixPassedChecks: failures.length === 0 }));

export const reviewBatchText = async (d: BatchReviewDeps, draft: BatchTextDraft) => {
  if (draft.record.confidence !== null) return show(d, draft, draft.record.confidence);
  const failures = await checkBatchText(d.authoring, d.nlp, d.progress, draft);
  return draft.fixed ? afterFix(d, draft, failures) : firstPass(d, draft, failures);
};
