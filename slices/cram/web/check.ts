import { grade } from "@ibbun/content-graph/grade";
import type { FacetName, FacetOutcome, QuestionFacet } from "../contract.ts";

export type Inputs = Partial<Record<FacetName, string>>;

export const checkLocally = (facets: QuestionFacet[], inputs: Inputs): FacetOutcome[] =>
  facets.map(({ facet, answerData }) => {
    const { [facet]: input = "" } = inputs;
    return { facet, ...grade(answerData, input) };
  });

export const retryMessage = (results: FacetOutcome[]): string | null => {
  const retry = results.find((r) => r.outcome === "retry");
  if (!retry) return null;
  const { message = "Type your answer in Japanese, or in English for a meaning." } = retry;
  return message;
};

export const revealedAnswer = (answerData: QuestionFacet["answerData"]): string =>
  answerData.facet === "japanese" ? answerData.accepted.slice(0, 1).map((a) => a.written).join("") : answerData.meanings.map((m) => m.text).join(", ");
