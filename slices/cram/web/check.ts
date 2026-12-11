import { grade } from "@ibbun/content-graph/grade";
import type { FacetName, FacetOutcome, QuestionFacet } from "../contract.ts";

export type Inputs = Partial<Record<FacetName, string>>;

export const checkLocally = (facets: QuestionFacet[], inputs: Inputs): FacetOutcome[] =>
  facets.map(({ facet, answerData }) => ({ facet, ...grade(answerData, inputs[facet] ?? "") }));

export const retryMessage = (results: FacetOutcome[]): string | null => {
  const retry = results.find((r) => r.outcome === "retry");
  return retry ? (retry.message ?? "Type your answer in Japanese, or in English for a meaning.") : null;
};

export const revealedAnswer = (answerData: QuestionFacet["answerData"]): string =>
  answerData.facet === "japanese" ? (answerData.accepted[0]?.written ?? "") : answerData.meanings.map((m) => m.text).join(", ");
