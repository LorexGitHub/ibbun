import { grade, normalise } from "@ibbun/content-graph/grade";
import type { StudyItemId } from "@ibbun/shared";
import type { AnswerMode, Facet, GrabCard, ReviewPrompt, Submission, SubmitResponse } from "../contract.ts";

type FacetData = ReviewPrompt["facets"][number];
type Given = { facet: Facet; input: string; attempts: string[] };

export type FacetOutcome = {
  facet: Facet;
  rawInput: string;
  normalisedInput: string;
  outcome: "pass" | "fail";
  matchedAnswerId?: string;
  message?: string;
};

export const coversFacets = (expected: FacetData[], given: Given[]) =>
  given.length === expected.length && expected.every((e) => given.some((g) => g.facet === e.facet));

// why: the request carries only the typed input; the grade is recomputed so a forged pass is never stored
export const regrade = (expected: FacetData[], given: Given[], revealed: boolean): FacetOutcome[] | null => {
  const graded = expected.map(({ facet, answerData }) => {
    const { input } = given.find((g) => g.facet === facet)!;
    return { facet, input, result: grade(answerData, input) };
  });
  if (!revealed && graded.some((g) => g.result.outcome === "retry")) return null;
  return graded.map(({ facet, input, result }) => ({
    facet,
    rawInput: input,
    normalisedInput: normalise(input),
    outcome: !revealed && result.outcome === "pass" ? "pass" : "fail",
    ...(result.matchedAnswerId && { matchedAnswerId: result.matchedAnswerId }),
    ...(result.message && { message: result.message }),
  }));
};

export const gradeTaken = (expected: FacetData[], taken: GrabCard, target: StudyItemId): FacetOutcome[] =>
  expected.map(({ facet }) => ({
    facet,
    rawInput: taken.pattern,
    normalisedInput: normalise(taken.pattern),
    outcome: taken.studyItemId === target ? "pass" : "fail",
  }));

const answeredBy = ({ revealed, taken }: Submission): { answeredBy?: AnswerMode } => (revealed ? {} : { answeredBy: taken ? "tap" : "type" });

export const detailOf = (request: Submission) => ({
  ...answeredBy(request),
  attempts: request.facets.flatMap((f) => f.attempts.map((input) => ({ facet: f.facet, input }))),
  hintsOpened: request.hintsOpened,
  revealed: request.revealed,
  timeToAnswerMs: request.timeToAnswerMs,
});

export const responseOf = (results: FacetOutcome[]): SubmitResponse => ({
  passed: results.every((r) => r.outcome === "pass"),
  facets: results.map(({ facet, outcome, matchedAnswerId, message }) => ({ facet, outcome, matchedAnswerId, message })),
});

export const storedFacets = (results: FacetOutcome[]) => results.map(({ message: _, ...facet }) => facet);
