import type { GenerationRun, RequestRuns } from "@ibbun/content-graph/authoring";
import type { BatchConfidence } from "@ibbun/progress";
import type { ConfidenceReport } from "./wire.ts";

export type Figures = Omit<ConfidenceReport, "range">;

// why: the reviewer's runs carry its rubric version (`batch-text/v1`); the writer's carry the prompt template version (`batch-text/1`).
const isReviewerRun = (run: GenerationRun) => /^batch-text\/v\d+$/.test(run.promptTemplateVersion);

export const percentile = (values: number[], rank: number): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(rank * sorted.length) - 1]!;
};

const mean = (values: number[]): number | null => (values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length);

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

type Priced = { cost: number; input: number; output: number };

const priced = (runs: GenerationRun[]): Priced => ({
  cost: sum(runs.map((r) => r.cost)),
  input: sum(runs.map((r) => r.inputTokens ?? 0)),
  output: sum(runs.map((r) => r.outputTokens ?? 0)),
});

const roleCost = (perText: Priced[]) => ({
  mean: mean(perText.map((p) => p.cost)),
  p90: percentile(perText.map((p) => p.cost), 0.9),
  inputTokens: mean(perText.map((p) => p.input)),
  outputTokens: mean(perText.map((p) => p.output)),
});

const shareOf = (count: number, of: number) => count / of;

export const figuresOf = ({ texts, requests, lowShareThreshold }: { texts: BatchConfidence[]; requests: RequestRuns[]; lowShareThreshold: number }): Figures => {
  const rated = texts.filter((t) => t.confidence !== null);
  const count = (level: "high" | "medium" | "low") => rated.filter((t) => t.confidence === level).length;
  const shares = rated.length === 0 ? null : { high: shareOf(count("high"), rated.length), medium: shareOf(count("medium"), rated.length), low: shareOf(count("low"), rated.length) };

  const written = new Set(texts.map((t) => t.passageId));
  const byTarget = new Map(requests.map((r) => [r.request.targetId, r]));
  const ofTexts = texts.flatMap((t) => byTarget.get(t.passageId) ?? []);
  const runs = ofTexts.map(({ runs: all }) => ({ writer: all.filter((r) => !isReviewerRun(r)), reviewer: all.filter(isReviewerRun) }));
  const perText = runs.map((r) => ({ writer: priced(r.writer), reviewer: priced(r.reviewer) }));

  return {
    confidence: { texts: texts.length, pending: texts.length - rated.length, shares },
    withoutText: requests.filter(({ request }) => request.status === "failed" && !written.has(request.targetId)).length,
    lowShareThreshold,
    lowOverThreshold: shares !== null && shares.low > lowShareThreshold,
    cost: {
      texts: ofTexts.length,
      unsplitRuns: ofTexts.flatMap(({ runs: all }) => all).filter((r) => r.inputTokens === null || r.outputTokens === null).length,
      total: { mean: mean(perText.map((p) => p.writer.cost + p.reviewer.cost)), p90: percentile(perText.map((p) => p.writer.cost + p.reviewer.cost), 0.9) },
      writer: roleCost(perText.map((p) => p.writer)),
      reviewer: roleCost(perText.map((p) => p.reviewer)),
    },
  };
};
