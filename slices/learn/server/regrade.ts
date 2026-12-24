import { grade, normalise } from "@ibbun/content-graph/grade";
import type { Facet } from "../contract.ts";
import type { FacetData } from "./prompt.ts";

type Given = { facet: Facet; input: string };

export type FacetOutcome = {
  facet: Facet;
  rawInput: string;
  normalisedInput: string;
  outcome: "pass" | "fail";
  matchedAnswerId?: string;
};

export const coversFacets = (expected: FacetData[], given: Given[]) =>
  given.length === expected.length && expected.every((e) => given.some((g) => g.facet === e.facet));

export const regrade = (expected: FacetData[], given: Given[]): FacetOutcome[] | null => {
  const graded = expected.map(({ facet, answerData }) => {
    const { input } = given.find((g) => g.facet === facet)!;
    return { facet, input, result: grade(answerData, input) };
  });
  if (graded.some((g) => g.result.outcome === "retry")) return null;
  return graded.map(({ facet, input, result }) => ({
    facet,
    rawInput: input,
    normalisedInput: normalise(input),
    outcome: result.outcome === "pass" ? "pass" : "fail",
    ...(result.matchedAnswerId && { matchedAnswerId: result.matchedAnswerId }),
  }));
};

export const takenOutcomes = (expected: FacetData[], pattern: string): FacetOutcome[] =>
  expected.map(({ facet }) => ({ facet, rawInput: pattern, normalisedInput: normalise(pattern), outcome: "pass" }));
